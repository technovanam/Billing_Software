// Public payment links, checkout confirmation and webhook: only money Razorpay
// confirms changes an invoice, invoice numbers never identify an invoice, and
// each payment is applied once.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const express = require('express');
const { createFakeFirestore } = require('../helpers/fakeFirestore');
const { createPublicPayments } = require('../../payments/publicPayments');

const KEY_SECRET = 'test_key_secret';
const WEBHOOK_SECRET = 'test_webhook_secret';
const UID = 'ownerUid0000000001';
const INV = 'invDoc00000000000001';
const TOKEN = 'a'.repeat(8) + '0123456789abcdef0123456789';
const INV_PATH = `users/${UID}/invoices/${INV}`;

const sign = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

async function setup({ invoice = {} } = {}) {
  const db = createFakeFirestore();
  db.store.set(`users/${UID}`, { companyName: 'Acme Traders', email: 'acme@example.com' });
  db.store.set(INV_PATH, { invoiceNumber: '008/2026-27', amount: 1000, paidAmount: 0, status: 'Unpaid', paymentToken: TOKEN, client: { name: 'Ravi' }, ...invoice });

  const orders = new Map();
  const payments = new Map();
  let n = 0;
  const razorpay = {
    orders: {
      create: async (o) => { const id = `order_TEST${String(++n).padStart(6, '0')}`; const order = { id, ...o }; orders.set(id, order); return order; },
      fetch: async (id) => { if (!orders.has(id)) throw new Error('no order'); return orders.get(id); },
    },
    payments: { fetch: async (id) => { if (!payments.has(id)) throw new Error('no payment'); return payments.get(id); } },
  };

  const app = express();
  app.use(express.json({ verify: (req, res, buf) => { if (req.originalUrl.startsWith('/api/payment/webhook')) req.rawBody = buf; } }));
  const authenticateRequest = (req, res, next) => {
    if (req.headers.authorization !== 'Bearer owner') return res.status(401).json({ error: 'Sign in required.' });
    req.user = { uid: UID };
    return next();
  };
  createPublicPayments({
    db: () => db, razorpay, keyId: 'rzp_test_key', keySecret: KEY_SECRET, webhookSecret: WEBHOOK_SECRET,
    rateLimiter: (req, res, next) => next(), authenticateRequest,
  }).register(app);

  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  return { db, orders, payments, call, close: () => new Promise((r) => server.close(r)), invoice: () => db.store.get(INV_PATH) };
}

test('an invoice number does not open or pay an invoice', async () => {
  const t = await setup();
  try {
    for (const id of ['008_2026-27', '008%2F2026-27', INV]) {
      assert.equal((await t.call('GET', `/api/public/payment/invoice/${id}`)).status, 404, id);
      assert.equal((await t.call('POST', '/api/public/payment/record', { token: id, transactionId: 'UTR123456789' })).status, 404, id);
      assert.equal((await t.call('POST', '/api/public/payment/create-order', { token: id })).status, 404, id);
    }
    assert.equal(t.invoice().status, 'Unpaid');
  } finally { await t.close(); }
});

test('a token link opens the invoice without revealing its document path', async () => {
  const t = await setup();
  try {
    const r = await t.call('GET', `/api/public/payment/invoice/${TOKEN}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.invoiceNumber, '008/2026-27');
    assert.equal(r.body.userId, null);
    assert.equal(r.body.invoiceId, null);
    const byRef = await t.call('GET', `/api/public/payment/invoice/${UID}/${INV}`);
    assert.equal(byRef.status, 200);
    assert.equal(byRef.body.invoiceId, INV);
  } finally { await t.close(); }
});

test('a disabled link cannot be used through the document path either', async () => {
  const t = await setup({ invoice: { paymentLinkDisabled: true } });
  try {
    assert.equal((await t.call('GET', `/api/public/payment/invoice/${UID}/${INV}`)).status, 403);
    assert.equal((await t.call('POST', '/api/public/payment/create-order', { userId: UID, invoiceId: INV })).status, 403);
  } finally { await t.close(); }
});

test('a UTR is only a claim: the invoice stays unpaid', async () => {
  const t = await setup();
  try {
    const r = await t.call('POST', '/api/public/payment/record', { token: TOKEN, amount: 999999, transactionId: 'UTR123456789' });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'PENDING_VERIFICATION');
    const inv = t.invoice();
    assert.equal(inv.status, 'Unpaid');
    assert.equal(inv.paidAmount, 0);
    assert.equal(inv.paymentClaim.utr, 'UTR123456789');
    assert.equal(inv.paymentClaim.amount, 1000); // capped at the balance
    assert.equal([...t.db.store.keys()].filter((k) => k.includes('/payments/')).length, 0);
    assert.equal((await t.call('POST', '/api/public/payment/record', { token: TOKEN, transactionId: 'x' })).status, 400);
  } finally { await t.close(); }
});

test('checkout confirmation needs a valid signature and a captured Razorpay payment', async () => {
  const t = await setup({ invoice: { paidAmount: 400, status: 'Partial' } });
  try {
    const order = await t.call('POST', '/api/public/payment/create-order', { token: TOKEN });
    assert.equal(order.status, 200);
    assert.equal(order.body.amount, 60000); // balance, in paise
    const orderId = order.body.orderId;
    const paymentId = 'pay_TEST000001';

    // Forged signature
    let r = await t.call('POST', '/api/public/payment/confirm', { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: 'f'.repeat(64) });
    assert.equal(r.status, 400);

    // Valid signature but not captured yet
    const signature = sign(KEY_SECRET, `${orderId}|${paymentId}`);
    t.payments.set(paymentId, { id: paymentId, order_id: orderId, amount: 60000, currency: 'INR', status: 'authorized', method: 'upi' });
    r = await t.call('POST', '/api/public/payment/confirm', { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature });
    assert.equal(r.status, 202);
    assert.equal(t.invoice().paidAmount, 400);

    // Captured: recorded once, with the amount Razorpay reports
    t.payments.get(paymentId).status = 'captured';
    r = await t.call('POST', '/api/public/payment/confirm', { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'Paid');
    assert.equal(t.invoice().paidAmount, 1000);
    assert.ok(t.db.store.get(`users/${UID}/payments/rzp_${paymentId}`));

    // Replay does not add the money again
    r = await t.call('POST', '/api/public/payment/confirm', { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature });
    assert.equal(r.body.alreadyProcessed, true);
    assert.equal(t.invoice().paidAmount, 1000);
  } finally { await t.close(); }
});

test('webhook checks the signature over the raw body and applies each payment once', async () => {
  const t = await setup();
  try {
    const order = await t.call('POST', '/api/public/payment/create-order', { token: TOKEN });
    const payment = { id: 'pay_TEST000002', order_id: order.body.orderId, amount: 100000, currency: 'INR', status: 'captured', method: 'card' };
    // Odd spacing on purpose: re-serialising the JSON would change the bytes.
    const raw = `{"event":  "payment.captured", "payload": {"payment": {"entity": ${JSON.stringify(payment)}}}}`;

    let r = await t.call('POST', '/api/payment/webhook', raw, { 'x-razorpay-signature': sign(WEBHOOK_SECRET, JSON.stringify(JSON.parse(raw))) });
    assert.equal(r.status, 400, 'signature of the re-serialised body must not pass');

    r = await t.call('POST', '/api/payment/webhook', raw, { 'x-razorpay-signature': sign(WEBHOOK_SECRET, raw) });
    assert.equal(r.status, 200);
    assert.equal(t.invoice().status, 'Paid');
    assert.equal(t.invoice().paidAmount, 1000);

    r = await t.call('POST', '/api/payment/webhook', raw, { 'x-razorpay-signature': sign(WEBHOOK_SECRET, raw) });
    assert.equal(r.body.alreadyProcessed, true);
    assert.equal(t.invoice().paidAmount, 1000);
  } finally { await t.close(); }
});

test('orders not created for an invoice link never change an invoice', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('POST', '/create-razorpay-order', { amount: 10 })).status, 401);
    assert.equal((await t.call('POST', '/verify-razorpay-payment', {})).status, 401);

    // An owner order cannot smuggle in invoice-link notes.
    const r = await t.call('POST', '/create-razorpay-order', { amount: 1000, notes: { kind: 'invoice_link', userId: UID, invoiceId: INV } }, { Authorization: 'Bearer owner' });
    assert.equal(r.status, 200);
    const stored = t.orders.get(r.body.orderId);
    assert.equal(stored.notes.kind, undefined);
    assert.equal(stored.notes.invoiceId, undefined);

    const payment = { id: 'pay_TEST000003', order_id: r.body.orderId, amount: 100000, currency: 'INR', status: 'captured' };
    const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } });
    const w = await t.call('POST', '/api/payment/webhook', raw, { 'x-razorpay-signature': sign(WEBHOOK_SECRET, raw) });
    assert.equal(w.body.status, 'ignored');
    assert.equal(t.invoice().status, 'Unpaid');
  } finally { await t.close(); }
});
