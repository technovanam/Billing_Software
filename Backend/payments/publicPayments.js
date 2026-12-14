// Public invoice payment links, Razorpay checkout and the Razorpay webhook.
//
// Security model:
// - A payment link names an invoice either by its random paymentToken
//   (/pay/{token}) or by {userId, invoiceId}, where invoiceId is the random
//   Firestore document id. Invoice numbers are never accepted: they are
//   sequential and the same series exists in every business.
// - Only money Razorpay confirms changes an invoice: a checkout signature
//   that verifies, plus the payment fetched back from Razorpay (status
//   captured, same order, actual amount), or a signed webhook. Each Razorpay
//   payment is applied once (payments/rzp_{paymentId} is written in the same
//   transaction as the invoice).
// - A customer's UPI / bank-transfer reference (UTR) is stored as a claim for
//   the business to check. It does not mark the invoice paid.
const crypto = require('crypto');
const admin = require('firebase-admin');

const TOKEN_RE = /^[A-Za-z0-9]{16,128}$/;
const DOC_ID_RE = /^[A-Za-z0-9_-]{15,128}$/;
const PAYMENT_ID_RE = /^pay_[A-Za-z0-9]{6,40}$/;
const ORDER_ID_RE = /^order_[A-Za-z0-9]{6,40}$/;
const ORDER_KIND = 'invoice_link';

function safeEqual(a, b) {
  const A = Buffer.from(String(a || ''));
  const B = Buffer.from(String(b || ''));
  return A.length === B.length && A.length > 0 && crypto.timingSafeEqual(A, B);
}

function hmacHex(secret, data) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

function invoiceTotals(data) {
  const total = Number(data.amount || data.total || 0);
  const paid = Number(data.paidAmount || 0);
  return { total, paid, balance: Math.max(0, Math.round((total - paid) * 100) / 100) };
}

function isPaid(data) {
  const { total, paid } = invoiceTotals(data);
  return (data.status || '').toLowerCase() === 'paid' || (data.paymentStatus || '').toUpperCase() === 'PAID' || (total > 0 && paid >= total);
}

function linkBlocked(data) {
  if (data.paymentTokenStatus === 'DISABLED' || data.paymentLinkDisabled === true) return { status: 403, code: 'DISABLED', message: 'This payment link has been disabled by the business.' };
  if ((data.status || '').toLowerCase() === 'cancelled') return { status: 400, code: 'CANCELLED', message: 'This invoice is no longer payable. Please contact the business.' };
  if (data.paymentTokenExpiresAt) {
    const exp = new Date(data.paymentTokenExpiresAt);
    if (!Number.isNaN(exp.getTime()) && new Date() > exp) return { status: 410, code: 'EXPIRED', message: 'This payment link has expired. Please contact the business for a new link.' };
  }
  return null;
}

function createPublicPayments({ db, razorpay, keyId, keySecret, webhookSecret, rateLimiter, authenticateRequest, onSubscriptionEvent = null }) {
  async function findByToken(token) {
    const t = String(token || '').trim();
    if (!TOKEN_RE.test(t)) return null;
    const snap = await db().collectionGroup('invoices').where('paymentToken', '==', t).limit(2).get();
    if (snap.size !== 1) return null; // none, or an (astronomically unlikely) clash
    const doc = snap.docs[0];
    const userId = doc.ref.parent.parent ? doc.ref.parent.parent.id : null;
    if (!userId) return null;
    return { docRef: doc.ref, docId: doc.id, userId, data: doc.data(), byToken: true };
  }

  async function findByRef(userId, invoiceId) {
    const u = String(userId || '');
    const i = String(invoiceId || '');
    if (!DOC_ID_RE.test(u) || !DOC_ID_RE.test(i)) return null;
    const ref = db().collection('users').doc(u).collection('invoices').doc(i);
    const snap = await ref.get();
    if (!snap.exists) return null;
    return { docRef: ref, docId: snap.id, userId: u, data: snap.data(), byToken: false };
  }

  // body / params: { token } or { userId, invoiceId }
  function resolve({ token, userId, invoiceId }) {
    if (token) return findByToken(token);
    if (userId && invoiceId) return findByRef(userId, invoiceId);
    return Promise.resolve(null);
  }

  // Adds one Razorpay payment to an invoice, once.
  async function applyGatewayPayment({ userId, invoiceId, paymentId, orderId, amountPaise, method, source }) {
    const userRef = db().collection('users').doc(userId);
    const invRef = userRef.collection('invoices').doc(invoiceId);
    const payRef = userRef.collection('payments').doc(`rzp_${paymentId}`);
    return db().runTransaction(async (tx) => {
      const [paySnap, invSnap] = await Promise.all([tx.get(payRef), tx.get(invRef)]);
      if (paySnap.exists) return { alreadyProcessed: true };
      if (!invSnap.exists) return { notFound: true };
      const data = invSnap.data();
      const { total, paid } = invoiceTotals(data);
      const amount = Math.round(Number(amountPaise || 0)) / 100;
      const newPaid = Math.round((paid + amount) * 100) / 100;
      const fully = total > 0 && newPaid >= total - 0.5;
      const status = fully ? 'Paid' : 'Partial';
      const today = new Date().toLocaleDateString('en-GB');
      tx.create(payRef, {
        invoiceId,
        invoiceNumber: data.invoiceNumber || '',
        customerName: data.client?.name || data.clientName || data.customerName || 'Customer',
        clientId: data.clientId || data.client?.id || '',
        amount,
        currency: 'INR',
        paymentMethod: method || 'Razorpay',
        transactionId: paymentId,
        gatewayPaymentId: paymentId,
        gatewayOrderId: orderId || '',
        paymentDate: today,
        status: 'Completed',
        paymentStatus: 'PAID',
        notes: `Paid online via Razorpay (${source})`,
        paidAt: admin.firestore.FieldValue.serverTimestamp(),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      tx.update(invRef, {
        status,
        paymentStatus: fully ? 'PAID' : 'PARTIAL',
        paidAmount: newPaid,
        paymentMethod: method || 'Razorpay',
        transactionId: paymentId,
        gatewayPaymentId: paymentId,
        gatewayOrderId: orderId || '',
        paymentDate: today,
        paidAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return { status, paidAmount: newPaid };
    });
  }

  // Looks the order up at Razorpay: only orders this server created for an
  // invoice link carry trusted userId / invoiceId notes.
  async function invoiceForOrder(orderId) {
    const order = await razorpay.orders.fetch(orderId);
    const notes = order?.notes || {};
    if (notes.kind !== ORDER_KIND || !DOC_ID_RE.test(String(notes.userId || '')) || !DOC_ID_RE.test(String(notes.invoiceId || ''))) return null;
    return { userId: String(notes.userId), invoiceId: String(notes.invoiceId), order };
  }

  function register(app) {
    const publicInvoiceHandler = async (req, res) => {
      try {
        const inv = await resolve({ token: req.params.token, userId: req.params.userId, invoiceId: req.params.invoiceId });
        if (!inv) return res.status(404).json({ success: false, status: 'INVALID', error: 'INVALID_OR_DISABLED_TOKEN' });
        const data = inv.data;

        const blocked = linkBlocked(data);
        if (blocked) return res.status(blocked.status).json({ success: false, status: blocked.code, invoiceNumber: data.invoiceNumber, message: blocked.message });

        const { total, paid, balance } = invoiceTotals(data);
        if (isPaid(data)) {
          return res.json({
            success: false,
            status: 'PAID',
            invoiceNumber: data.invoiceNumber,
            amountPaid: paid || total,
            gatewayPaymentId: data.gatewayPaymentId || data.transactionId || '',
            paidAt: data.paidAt || data.updatedAt || null,
          });
        }

        // Seller details saved on the invoice, else the business's own profile.
        let seller = data.seller && data.seller.companyName ? data.seller : null;
        if (!seller) {
          const userDoc = await db().collection('users').doc(inv.userId).get();
          const u = userDoc.exists ? userDoc.data() : {};
          seller = {
            companyName: u.companyName || '', gstin: u.gstin || '', address: u.address || '', city: u.city || '',
            state: u.state || '', pincode: u.pincode || '', phone: u.phone || '', logoURL: u.logoURL || '', bank: u.bank || {},
          };
        }
        const companyAddress = [seller.address, [seller.city, seller.state, seller.pincode].filter(Boolean).join(', ')].filter(Boolean).join(', ');
        const formatDate = (val) => {
          if (!val) return 'N/A';
          if (typeof val === 'string') return val;
          if (val._seconds) return new Date(val._seconds * 1000).toISOString().slice(0, 10);
          if (typeof val.toDate === 'function') return val.toDate().toISOString().slice(0, 10);
          if (val instanceof Date) return val.toISOString().slice(0, 10);
          return String(val);
        };

        return res.json({
          success: true,
          status: 'UNPAID',
          // A token link never reveals the document path (revoking the token
          // must revoke access). A {userId, invoiceId} link already has it.
          token: inv.byToken ? data.paymentToken : null,
          invoiceId: inv.byToken ? null : inv.docId,
          userId: inv.byToken ? null : inv.userId,
          invoiceNumber: data.invoiceNumber,
          invoiceDate: formatDate(data.invoiceDate),
          customerName: data.client?.name || data.clientName || data.customerName || 'Customer',
          client: data.client || { name: data.clientName || data.customerName || 'Customer' },
          items: data.items || data.products || [],
          poNumber: data.poNumber || '',
          dcNumber: data.dcNumber || '',
          cgst: data.cgst || 0,
          sgst: data.sgst || 0,
          igst: data.igst || 0,
          isRoundOff: data.isRoundOff || false,
          isGstEnabled: data.isGstEnabled !== false,
          gstVersion: data.gstVersion || null,
          isInterState: Boolean(data.isInterState),
          placeOfSupply: data.placeOfSupply || null,
          taxableAmount: data.taxableAmount ?? null,
          cgstAmount: data.cgstAmount ?? null,
          sgstAmount: data.sgstAmount ?? null,
          igstAmount: data.igstAmount ?? null,
          roundOffAmount: data.roundOffAmount ?? null,
          taxBreakup: data.taxBreakup || [],
          hsnSummary: data.hsnSummary || [],
          declaration: data.declaration || '',
          amount: total,
          balanceDue: balance,
          dueDate: formatDate(data.dueDate),
          paymentClaimPending: data.paymentClaim?.status === 'PENDING_VERIFICATION',
          seller,
          companyName: seller.companyName,
          logoURL: seller.logoURL,
          companyAddress,
          companyPhone: seller.phone,
          companyGstin: seller.gstin,
        });
      } catch (error) {
        console.error('Public fetch error:', error);
        return res.status(500).json({ error: 'Failed to fetch payment details' });
      }
    };
    app.get('/api/public/payment/invoice/:token', rateLimiter, publicInvoiceHandler);
    app.get('/api/public/payment/invoice/:userId/:invoiceId', rateLimiter, publicInvoiceHandler);

    // Razorpay order for the invoice's balance, calculated here.
    app.post('/api/public/payment/create-order', rateLimiter, async (req, res) => {
      try {
        const inv = await resolve(req.body || {});
        if (!inv) return res.status(404).json({ error: 'Invalid or expired payment link' });
        const blocked = linkBlocked(inv.data);
        if (blocked) return res.status(blocked.status).json({ error: blocked.message });
        const { balance } = invoiceTotals(inv.data);
        if (isPaid(inv.data) || balance <= 0) return res.status(400).json({ error: 'Invoice is already paid in full' });

        const order = await razorpay.orders.create({
          amount: Math.round(balance * 100),
          currency: 'INR',
          receipt: `inv_${inv.docId.slice(0, 30)}`,
          notes: { kind: ORDER_KIND, userId: inv.userId, invoiceId: inv.docId, invoiceNumber: String(inv.data.invoiceNumber || '').slice(0, 60) },
        });
        await inv.docRef.update({ gatewayOrderId: order.id, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
        return res.json({ success: true, orderId: order.id, amount: order.amount, currency: order.currency, keyId });
      } catch (error) {
        console.error('Create Payment Order Error:', error);
        return res.status(500).json({ error: 'Failed to create payment order' });
      }
    });

    // Checkout success: verify the signature, then ask Razorpay what was paid.
    app.post('/api/public/payment/confirm', rateLimiter, async (req, res) => {
      try {
        if (!keySecret) return res.status(503).json({ error: 'Online payments are not configured.' });
        const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
        if (!ORDER_ID_RE.test(String(orderId || '')) || !PAYMENT_ID_RE.test(String(paymentId || ''))) {
          return res.status(400).json({ error: 'Invalid payment details' });
        }
        if (!safeEqual(hmacHex(keySecret, `${orderId}|${paymentId}`), signature)) {
          return res.status(400).json({ error: 'Invalid payment signature' });
        }
        const target = await invoiceForOrder(orderId);
        if (!target) return res.status(400).json({ error: 'This payment is not for an invoice link' });
        const payment = await razorpay.payments.fetch(paymentId);
        if (payment.order_id !== orderId || payment.currency !== 'INR') return res.status(400).json({ error: 'Payment does not match the order' });
        if (payment.status !== 'captured') {
          // Authorised but not captured yet: the webhook records it on capture.
          return res.status(202).json({ success: true, pending: true, message: 'Payment received; confirmation is pending.' });
        }
        const result = await applyGatewayPayment({
          ...target, paymentId, orderId, amountPaise: payment.amount, method: payment.method || 'Razorpay', source: 'checkout',
        });
        if (result.notFound) return res.status(404).json({ error: 'Invoice not found' });
        return res.json({ success: true, ...result });
      } catch (error) {
        console.error('Payment confirm error:', error);
        return res.status(500).json({ error: 'Could not confirm the payment. If money was taken, it will be recorded automatically.' });
      }
    });

    // UPI / bank transfer reference from the customer: a claim for the
    // business to check against its bank statement. Never marks the invoice paid.
    app.post('/api/public/payment/record', rateLimiter, async (req, res) => {
      try {
        const body = req.body || {};
        const inv = await resolve(body);
        if (!inv) return res.status(404).json({ error: 'Invoice not found' });
        const blocked = linkBlocked(inv.data);
        if (blocked) return res.status(blocked.status).json({ error: blocked.message });
        if (isPaid(inv.data)) return res.status(400).json({ error: 'Invoice is already paid in full' });

        const utr = String(body.transactionId || '').trim();
        if (!/^[A-Za-z0-9-]{6,40}$/.test(utr)) return res.status(400).json({ error: 'Enter a valid UTR / transaction reference (6-40 letters or digits).' });
        const { balance } = invoiceTotals(inv.data);
        const claimed = Number(body.amount);
        const amount = Number.isFinite(claimed) && claimed > 0 ? Math.min(claimed, balance) : balance;

        await inv.docRef.update({
          paymentClaim: {
            status: 'PENDING_VERIFICATION',
            utr,
            amount,
            method: String(body.paymentMethod || 'UPI / Bank Transfer').slice(0, 40),
            submittedAt: new Date().toISOString(),
          },
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return res.json({ success: true, status: 'PENDING_VERIFICATION' });
      } catch (error) {
        console.error('Public payment claim error:', error);
        return res.status(500).json({ error: 'Failed to submit payment reference' });
      }
    });

    // Signed Razorpay events. The signature covers the raw request bytes,
    // which express.json keeps in req.rawBody (see server.js).
    app.post('/api/payment/webhook', async (req, res) => {
      try {
        if (!webhookSecret) {
          console.warn('Webhook refused: RAZORPAY_WEBHOOK_SECRET is not set in Backend/.env.');
          return res.status(503).json({ error: 'Webhook secret is not configured' });
        }
        if (!req.rawBody || !safeEqual(hmacHex(webhookSecret, req.rawBody), req.headers['x-razorpay-signature'])) {
          return res.status(400).json({ error: 'Invalid webhook signature' });
        }
        const event = req.body || {};
        if (onSubscriptionEvent && String(event.event || '').startsWith('subscription.')) {
          await onSubscriptionEvent(event);
          return res.json({ status: 'ok' });
        }
        if (event.event !== 'payment.captured' && event.event !== 'order.paid') return res.json({ status: 'ignored' });

        const payment = event.payload?.payment?.entity || {};
        if (!PAYMENT_ID_RE.test(String(payment.id || '')) || !ORDER_ID_RE.test(String(payment.order_id || ''))) return res.json({ status: 'ignored' });
        if (payment.status !== 'captured' || payment.currency !== 'INR') return res.json({ status: 'ignored' });

        const target = await invoiceForOrder(payment.order_id);
        if (!target) return res.json({ status: 'ignored', message: 'Not an invoice-link order' });
        const result = await applyGatewayPayment({
          ...target, paymentId: payment.id, orderId: payment.order_id, amountPaise: payment.amount, method: payment.method || 'Razorpay', source: `webhook ${event.event}`,
        });
        return res.json({ status: 'ok', ...result });
      } catch (error) {
        console.error('Webhook Error:', error);
        return res.status(500).json({ error: 'Internal Webhook Error' });
      }
    });

    // Owner-only checkout from the invoice screen (signed-in business owner).
    app.post('/create-razorpay-order', authenticateRequest, async (req, res) => {
      try {
        const amount = Number(req.body?.amount);
        if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) return res.status(400).json({ error: 'Valid amount is required' });
        const clientNotes = req.body?.notes && typeof req.body.notes === 'object' ? req.body.notes : {};
        const notes = {};
        for (const [k, v] of Object.entries(clientNotes).slice(0, 5)) {
          if (['kind', 'userId', 'invoiceId'].includes(k)) continue; // reserved for invoice-link orders
          notes[String(k).slice(0, 40)] = String(v ?? '').slice(0, 200);
        }
        notes.ownerUid = req.user.uid;
        const order = await razorpay.orders.create({
          amount: Math.round(amount * 100),
          currency: 'INR',
          receipt: String(req.body?.receipt || `rcpt_${Date.now()}`).slice(0, 40),
          notes,
        });
        return res.json({ success: true, orderId: order.id, amount: order.amount, currency: order.currency, keyId });
      } catch (error) {
        console.error('Razorpay Order Error:', error);
        return res.status(500).json({ error: 'Failed to create Razorpay order' });
      }
    });

    app.post('/verify-razorpay-payment', authenticateRequest, (req, res) => {
      if (!keySecret) return res.status(503).json({ error: 'Online payments are not configured.' });
      const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
      if (safeEqual(hmacHex(keySecret, `${orderId}|${paymentId}`), signature)) {
        return res.json({ success: true, message: 'Payment verified successfully', paymentId });
      }
      return res.status(400).json({ success: false, message: 'Invalid payment signature' });
    });
  }

  return { register, resolve, findByToken, findByRef, applyGatewayPayment, invoiceForOrder };
}

module.exports = { createPublicPayments, safeEqual, hmacHex, TOKEN_RE, DOC_ID_RE, ORDER_KIND };
