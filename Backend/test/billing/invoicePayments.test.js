const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const {
  verifyOrderSignature, verifyWebhookSignature, findInvoiceForPayment, payabilityProblem, applyGatewayPayment,
} = require('../../billing/invoicePayments');

// Firestore stand-in: users/{uid}/invoices|payments/{id}, a paymentToken
// collection-group query and transactions.
function fakeDb(seed = {}) {
  const store = new Map(Object.entries(seed));
  const docRef = (path) => {
    const parts = path.split('/');
    return {
      id: parts[parts.length - 1],
      path,
      parent: { parent: parts.length >= 4 ? { id: parts[parts.length - 3] } : null },
      collection: (name) => ({ doc: (id) => docRef(`${path}/${name}/${id}`) }),
      get: async () => snap(path),
    };
  };
  const snap = (path) => ({ exists: store.has(path), id: path.split('/').pop(), ref: docRef(path), data: () => store.get(path) });
  return {
    store,
    collection: (name) => ({ doc: (id) => docRef(`${name}/${id}`) }),
    collectionGroup: (name) => ({
      where: (field, _op, value) => ({
        limit: () => ({
          get: async () => {
            const docs = [...store.keys()]
              .filter((p) => p.split('/').slice(-2, -1)[0] === name && store.get(p)[field] === value)
              .map(snap);
            return { size: docs.length, empty: !docs.length, docs };
          },
        }),
      }),
    }),
    runTransaction: async (fn) => {
      const writes = [];
      const result = await fn({
        get: async (ref) => snap(ref.path),
        create: (ref, data) => writes.push(() => {
          if (store.has(ref.path)) throw new Error('already exists');
          store.set(ref.path, data);
        }),
        update: (ref, data) => writes.push(() => store.set(ref.path, { ...store.get(ref.path), ...data })),
      });
      writes.forEach((w) => w());
      return result;
    },
  };
}

const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const INV_ID = 'AbCdEfGhIjKlMnOpQrSt';
const seed = () => ({
  [`users/owner1/invoices/${INV_ID}`]: { invoiceNumber: '008/2026-27', amount: 1000, paidAmount: 0, status: 'Unpaid', paymentToken: TOKEN },
});

test('invoices are found only by token or owner + document id, never by invoice number', async () => {
  const db = fakeDb(seed());
  assert.equal((await findInvoiceForPayment(db, { token: TOKEN })).docId, INV_ID);
  assert.equal((await findInvoiceForPayment(db, { token: TOKEN })).userId, 'owner1');
  assert.equal((await findInvoiceForPayment(db, { uid: 'owner1xxxxxxxxxxxxxx', invoiceId: INV_ID })), null);
  assert.equal(await findInvoiceForPayment(db, { token: '008/2026-27' }), null);
  assert.equal(await findInvoiceForPayment(db, { token: '008_2026-27' }), null);
  assert.equal(await findInvoiceForPayment(db, { token: '' }), null);
  assert.equal(await findInvoiceForPayment(db, {}), null);
  // Short / guessable ids are refused outright.
  assert.equal(await findInvoiceForPayment(db, { uid: 'owner1', invoiceId: '008_2026-27' }), null);
});

test('owner uid + document id finds the invoice', async () => {
  const db = fakeDb({ 'users/OwnerUid0123456789ab/invoices/AbCdEfGhIjKlMnOpQrSt': { amount: 5 } });
  const inv = await findInvoiceForPayment(db, { uid: 'OwnerUid0123456789ab', invoiceId: INV_ID });
  assert.equal(inv.userId, 'OwnerUid0123456789ab');
});

test('a token shared by two invoices is refused', async () => {
  const db = fakeDb({ ...seed(), 'users/owner2/invoices/ZZZZZZZZZZZZZZZZZZZZ': { amount: 5, paymentToken: TOKEN } });
  assert.equal(await findInvoiceForPayment(db, { token: TOKEN }), null);
});

test('signatures: order checkout and webhook', () => {
  const secret = 's3cret';
  const sig = crypto.createHmac('sha256', secret).update('order_1|pay_1').digest('hex');
  assert.equal(verifyOrderSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: sig, secret }), true);
  assert.equal(verifyOrderSignature({ orderId: 'order_2', paymentId: 'pay_1', signature: sig, secret }), false);
  assert.equal(verifyOrderSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: sig, secret: '' }), false);
  const body = '{"event":"payment.captured"}';
  const wsig = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(verifyWebhookSignature(body, wsig, secret), true);
  assert.equal(verifyWebhookSignature(`${body} `, wsig, secret), false);
  assert.equal(verifyWebhookSignature(body, undefined, secret), false);
});

test('payability', () => {
  assert.equal(payabilityProblem({ amount: 10 }), null);
  assert.equal(payabilityProblem({ amount: 10, paidAmount: 10 }), 'PAID');
  assert.equal(payabilityProblem({ amount: 10, status: 'Cancelled' }), 'CANCELLED');
  assert.equal(payabilityProblem({ amount: 10, paymentLinkDisabled: true }), 'DISABLED');
  assert.equal(payabilityProblem({ amount: 10, paymentTokenExpiresAt: '2000-01-01' }), 'EXPIRED');
});

test('a captured payment is applied once, with the amount from Razorpay', async () => {
  const db = fakeDb(seed());
  const inv = await findInvoiceForPayment(db, { token: TOKEN });
  const payment = { id: 'pay_A', order_id: 'order_1', amount: 40000, status: 'captured', method: 'upi' };

  const first = await applyGatewayPayment(db, inv, payment);
  assert.deepEqual(first, { applied: true, status: 'Partial', paidAmount: 400 });
  const again = await applyGatewayPayment(db, inv, payment); // checkout confirm + webhook
  assert.equal(again.duplicate, true);
  assert.equal(db.store.get(`users/owner1/invoices/${INV_ID}`).paidAmount, 400);

  const rest = await applyGatewayPayment(db, inv, { ...payment, id: 'pay_B', amount: 60000 });
  assert.equal(rest.status, 'Paid');
  const invoice = db.store.get(`users/owner1/invoices/${INV_ID}`);
  assert.equal(invoice.paidAmount, 1000);
  assert.equal(invoice.status, 'Paid');
  assert.equal(db.store.get('users/owner1/payments/rzp_pay_A').amount, 400);
});

test('payments that are not captured are not applied', async () => {
  const db = fakeDb(seed());
  const inv = await findInvoiceForPayment(db, { token: TOKEN });
  assert.equal((await applyGatewayPayment(db, inv, { id: 'pay_C', amount: 100, status: 'authorized' })).applied, false);
  assert.equal(db.store.get(`users/owner1/invoices/${INV_ID}`).paidAmount, 0);
});
