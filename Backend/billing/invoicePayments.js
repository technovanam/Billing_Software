// Public "pay this invoice" links (Razorpay orders), kept separate from the
// platform subscription in subscription.js.
//
// Rules this file enforces:
// - An invoice is found only by an unguessable id: its paymentToken, or the
//   owner uid + the Firestore document id. Never by invoice number ("008/2026-27"
//   is easy to guess and would expose the customer's invoice and bank details).
// - An invoice is marked paid only with proof from Razorpay: a verified
//   checkout signature or a signed webhook, and the payment fetched from
//   Razorpay itself. The amount always comes from Razorpay, never the browser.
// - Each Razorpay payment is applied once: the payment record's id is
//   rzp_<paymentId>, created inside a transaction.
const crypto = require('crypto');

const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const DOC_ID_RE = /^[A-Za-z0-9_-]{16,128}$/;

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

function verifyOrderSignature({ orderId, paymentId, signature, secret }) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  return safeEqual(hmac(secret, `${orderId}|${paymentId}`), signature);
}

function verifyWebhookSignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false;
  return safeEqual(hmac(secret, rawBody), signature);
}

const newPaymentToken = () => crypto.randomBytes(16).toString('hex');

const wrap = (doc) => ({
  docRef: doc.ref,
  docId: doc.id,
  userId: doc.ref.parent.parent ? doc.ref.parent.parent.id : null,
  data: doc.data(),
});

/** { token } or { uid, invoiceId } -> { docRef, docId, userId, data } | null */
async function findInvoiceForPayment(db, { token, uid, invoiceId } = {}) {
  if (token) {
    const t = String(token).trim();
    if (!TOKEN_RE.test(t)) return null;
    const snap = await db.collectionGroup('invoices').where('paymentToken', '==', t).limit(2).get();
    // Two invoices with one token should never happen; refuse rather than guess.
    return snap.size === 1 ? wrap(snap.docs[0]) : null;
  }
  if (uid && invoiceId) {
    const u = String(uid);
    const id = String(invoiceId);
    if (!DOC_ID_RE.test(u) || !DOC_ID_RE.test(id)) return null;
    const doc = await db.collection('users').doc(u).collection('invoices').doc(id).get();
    return doc.exists ? wrap(doc) : null;
  }
  return null;
}

const invoiceTotal = (data) => Number(data.amount || data.total || 0);

// Why an invoice cannot take a payment right now (null when it can).
function payabilityProblem(data) {
  if (data.paymentTokenStatus === 'DISABLED' || data.paymentLinkDisabled === true) return 'DISABLED';
  if (String(data.status || '').toLowerCase() === 'cancelled') return 'CANCELLED';
  if (Math.max(0, invoiceTotal(data) - Number(data.paidAmount || 0)) <= 0 || String(data.status || '').toLowerCase() === 'paid') return 'PAID';
  if (data.paymentTokenExpiresAt) {
    const exp = new Date(data.paymentTokenExpiresAt).getTime();
    if (!Number.isNaN(exp) && Date.now() > exp) return 'EXPIRED';
  }
  return null;
}

/**
 * Apply a captured Razorpay payment (the entity fetched from Razorpay or taken
 * from a signed webhook) to an invoice. Safe to call more than once.
 * Returns { applied, duplicate, status, paidAmount }.
 */
async function applyGatewayPayment(db, inv, payment, { serverTimestamp = () => new Date(), source = 'Razorpay' } = {}) {
  if (!inv?.userId || !payment?.id) return { applied: false };
  if (payment.status && payment.status !== 'captured') return { applied: false, reason: 'not captured' };
  const amount = Number(payment.amount || 0) / 100;
  if (!(amount > 0)) return { applied: false, reason: 'no amount' };

  const userRef = db.collection('users').doc(inv.userId);
  const payRef = userRef.collection('payments').doc(`rzp_${payment.id}`);
  const invoiceRef = userRef.collection('invoices').doc(inv.docId);

  return db.runTransaction(async (tx) => {
    const [existing, invSnap] = await Promise.all([tx.get(payRef), tx.get(invoiceRef)]);
    if (existing.exists) return { applied: false, duplicate: true };
    if (!invSnap.exists) return { applied: false, reason: 'invoice missing' };
    const data = invSnap.data();
    const total = invoiceTotal(data);
    const paidAmount = Math.round((Number(data.paidAmount || 0) + amount) * 100) / 100;
    const status = paidAmount >= total - 0.5 ? 'Paid' : 'Partial';
    const method = payment.method || 'razorpay';
    const today = new Date().toLocaleDateString('en-GB');

    tx.create(payRef, {
      invoiceId: inv.docId,
      invoiceNumber: data.invoiceNumber || '',
      customerName: data.client?.name || data.clientName || data.customerName || 'Customer',
      clientId: data.clientId || data.client?.id || '',
      amount,
      currency: payment.currency || 'INR',
      paymentMethod: `Razorpay (${method})`,
      transactionId: payment.id,
      gatewayPaymentId: payment.id,
      gatewayOrderId: payment.order_id || '',
      paymentDate: today,
      paymentStatus: 'PAID',
      status: 'Completed',
      notes: `Paid online through the invoice payment link (${source})`,
      paidAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    tx.update(invoiceRef, {
      status,
      paymentStatus: status === 'Paid' ? 'PAID' : 'PARTIAL',
      paidAmount,
      paymentMethod: `Razorpay (${method})`,
      transactionId: payment.id,
      gatewayPaymentId: payment.id,
      gatewayOrderId: payment.order_id || data.gatewayOrderId || '',
      paymentDate: today,
      paidAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { applied: true, status, paidAmount };
  });
}

module.exports = {
  safeEqual,
  verifyOrderSignature,
  verifyWebhookSignature,
  newPaymentToken,
  findInvoiceForPayment,
  payabilityProblem,
  applyGatewayPayment,
  invoiceTotal,
};
