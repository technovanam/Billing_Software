require('dotenv').config();
const express = require('express');
const puppeteer = require('puppeteer');
const cors = require('cors');
const bodyParser = require('body-parser');
const admin = require('firebase-admin');
const cron = require('node-cron');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const Razorpay = require('razorpay');
const crypto = require('crypto');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Firebase Admin with real credentials, or no server at all (see firebaseAdmin.js).
const { initFirebaseAdmin } = require('./firebaseAdmin');
const gstLib = require('./lib/gst');
const gspClient = require('./einvoice/gspClient');
const returnsClient = require('./gst/returnsClient');
try {
    initFirebaseAdmin();
} catch (e) {
    console.error(e.message);
    process.exit(1);
}
const { verifyAuthHeader, AuthError } = require('./auth/verifyToken');
const firestore = () => admin.firestore();
const invoicePayments = require('./billing/invoicePayments');
const mailer = () => nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT || 587),
    secure: Number(process.env.EMAIL_PORT) === 465,
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASSWORD },
});

function requireAdmin() {
    if (!admin.apps.length) throw new Error('Firebase Admin is not configured. Add Backend/serviceAccountKey.json.');
}

// Owner routes. Tokens are always verified by Firebase Admin.
async function authenticateRequest(req, res, next) {
    try {
        const identity = await verifyAuthHeader(req.headers.authorization);
        req.user = { ...identity.claims, uid: identity.uid, email: identity.email, role: identity.role };
        return next();
    } catch (error) {
        const status = error instanceof AuthError ? error.status : 401;
        return res.status(status).json({ error: error.message || 'Authentication required' });
    }
}

function addSchedule(date, schedule) {
    const result = new Date(date);
    if (schedule === 'Week') result.setDate(result.getDate() + 7);
    else if (schedule === '2 Weeks') result.setDate(result.getDate() + 14);
    else result.setMonth(result.getMonth() + ({ Month: 1, '2 Months': 2, '3 Months': 3, '6 Months': 6, Year: 12 }[schedule] || 1));
    return result;
}

// The notice goes to the business that owns the invoice (its sign-in email),
// never to one fixed address shared by every business.
async function ownerEmail(userId) {
    try {
        return (await admin.auth().getUser(userId)).email || '';
    } catch (_) {
        return '';
    }
}

async function sendRecurringEmail(invoice, profile, userId) {
    if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
        console.warn('Recurring email skipped: SMTP environment variables are not configured.');
        return;
    }
    const recipientEmail = await ownerEmail(userId);
    if (!recipientEmail) return;
    await mailer().sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: recipientEmail,
        subject: `Recurring Invoice Generated - ${invoice.invoiceNumber}`,
        text: `Hello,\n\nA recurring invoice has been generated successfully.\n\nCustomer: ${invoice.customerName || ''}\nInvoice Number: ${invoice.invoiceNumber}\nInvoice Date: ${invoice.invoiceDate}\nDue Date: ${invoice.dueDate}\nAmount: ₹${invoice.amount}\n\nProfile: ${profile.profileName}\nRepeat Schedule: ${profile.repeatEvery}\n\nRegards,\nBill AI`,
    });
    console.log(`Recurring invoice email sent for ${invoice.invoiceNumber}`);
}

async function processRecurringInvoices(uid) {
    requireAdmin();
    const db = firestore();
    const userIds = uid ? [uid] : (await db.collection('users').get()).docs.map((doc) => doc.id);
    const processed = [];
    for (const userId of userIds) {
        const userRef = db.collection('users').doc(userId);
        const snapshot = await userRef.collection('recurringInvoices').get();
        if (snapshot.empty) continue;
        // Loaded once per business: seller details and existing numbers.
        const sellerProfile = (await userRef.get()).data() || {};
        const existingInvoices = (await userRef.collection('invoices').select('invoiceNumber').get()).docs.map((d) => d.data());
        for (const doc of snapshot.docs) {
            const profile = doc.data();
            const due = profile.status === 'Active' && profile.nextRunDate && new Date(profile.nextRunDate) <= new Date();
            if (!due || (!profile.neverExpires && profile.endsOn && profile.nextRunDate > profile.endsOn)) continue;
            const lockRef = doc.ref.collection('runs').doc(profile.nextRunDate);
            const lock = await db.runTransaction(async (transaction) => {
                const existing = await transaction.get(lockRef);
                if (existing.exists) return false;
                transaction.create(lockRef, { createdAt: admin.firestore.FieldValue.serverTimestamp() });
                return true;
            });
            if (!lock) continue;
            const invoiceRef = userRef.collection('invoices').doc();
            // Same financial-year series as invoices made by hand ("008/2026-27").
            const invoiceNumber = gstLib.nextInvoiceNumber(existingInvoices, new Date(profile.nextRunDate));
            existingInvoices.push({ invoiceNumber });
            const customerSnap = profile.customerId ? await userRef.collection('customers').doc(profile.customerId).get() : null;
            const customer = customerSnap && customerSnap.exists ? { id: customerSnap.id, ...customerSnap.data() } : profile.client || null;
            const invoice = {
                ...gstLib.invoiceFromRecurringProfile({
                    profile,
                    customer,
                    sellerProfile: { ...sellerProfile, email: sellerProfile.email || '' },
                    invoiceNumber,
                    runDate: profile.nextRunDate,
                }),
                userId,
                recurringInvoiceId: doc.id,
                source: 'Recurring',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            };
            const nextRunDate = addSchedule(new Date(profile.nextRunDate), profile.repeatEvery).toISOString().slice(0, 10);
            await invoiceRef.set(invoice);
            await doc.ref.update({ lastRunDate: profile.nextRunDate, nextRunDate, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
            await sendRecurringEmail(invoice, profile, userId).catch((err) => console.error('Recurring email failed:', err.message));
            processed.push({ profileId: doc.id, invoiceNumber });
        }
    }
    if (processed.length) console.log(`Processed ${processed.length} recurring invoice(s).`);
    return processed;
}

// Subscription Lifecycle Management
async function processSubscriptions() {
    requireAdmin();
    const db = firestore();
    console.log('Running Subscription Lifecycle Check...');
    
    try {
        const snapshot = await db.collection('users').get();
        const now = new Date();
        const batch = db.batch();
        let updateCount = 0;

        for (const doc of snapshot.docs) {
            const data = doc.data();
            let newStatus = data.status;

            // Trial / autopay accounts are driven by Razorpay webhooks
            // (billing/subscription.js); Razorpay's own retries are the grace period.
            if (data.billingModel === 'trial') continue;
            // If they don't have an expiry, skip
            if (!data.subscriptionExpiry) continue;

            const expiryDate = new Date(data.subscriptionExpiry);
            if (Number.isNaN(expiryDate.getTime())) continue;
            // Only undo a status this job set itself: a suspension by a platform
            // admin stays until an admin lifts it.
            const setByLifecycle = data.lifecycleAuto === true;

            // Check if expired
            if (expiryDate < now && data.status !== 'Suspended' && (data.status !== 'Expired' || setByLifecycle)) {
                // Determine grace period (e.g. 3 days)
                const gracePeriod = new Date(expiryDate);
                gracePeriod.setDate(gracePeriod.getDate() + 3);

                if (now > gracePeriod) {
                    newStatus = 'Suspended';
                } else {
                    newStatus = 'Expired'; // Expired but in grace period
                }
            } else if (expiryDate >= now && setByLifecycle && (data.status === 'Suspended' || data.status === 'Expired')) {
                // If they renewed, reactivate
                newStatus = 'Active';
            }

            if (newStatus !== data.status) {
                batch.update(doc.ref, {
                    status: newStatus,
                    lifecycleAuto: newStatus !== 'Active',
                    updatedAt: admin.firestore.FieldValue.serverTimestamp()
                });
                
                // Audit Log
                const logRef = db.collection('auditLogs').doc();
                batch.set(logRef, {
                    action: newStatus === 'Suspended' ? 'SYSTEM_SUSPENSION' : newStatus === 'Expired' ? 'SYSTEM_EXPIRATION' : 'SYSTEM_ACTIVATION',
                    module: 'Subscription Lifecycle',
                    targetId: doc.id,
                    targetName: data.companyName || 'Unknown Business',
                    details: `Automated lifecycle transition from ${data.status} to ${newStatus}`,
                    adminName: 'System Cron',
                    adminEmail: 'system@technovanam.com',
                    timestamp: admin.firestore.FieldValue.serverTimestamp()
                });
                
                updateCount++;
            }
        }

        if (updateCount > 0) {
            await batch.commit();
            console.log(`Updated ${updateCount} tenant subscription statuses.`);
        }
    } catch (error) {
        console.error('Subscription processing error:', error);
    }
}

// Analytics Aggregation Engine
async function aggregatePlatformAnalytics() {
    requireAdmin();
    const db = firestore();
    console.log('Running Platform Analytics Aggregator...');
    
    try {
        const usersSnap = await db.collection('users').get();
        let totalBusinesses = 0;
        let activeBusinesses = 0;
        let totalUsers = 0; // Staff
        let totalSales = 0;

        for (const doc of usersSnap.docs) {
            totalBusinesses++;
            const data = doc.data();
            if (data.status === 'Active') activeBusinesses++;

            // Count staff users
            const staffSnap = await doc.ref.collection('staff').get();
            totalUsers += staffSnap.size;

            // Aggregate sales (Assuming sales exist in invoices or a totalSales metric)
            if (data.totalSales) totalSales += data.totalSales;
        }

        // Gather payments for revenue calculation
        let totalRevenue = 0;
        try {
            const paymentsSnap = await db.collectionGroup('payments').where('status', '==', 'Successful').get();
            paymentsSnap.forEach(p => {
                totalRevenue += p.data().amount || 0;
            });
        } catch (cgError) {
            console.warn('Notice: CollectionGroup index missing or building for payments (status). Using fallback scan.');
            for (const doc of usersSnap.docs) {
                try {
                    const paymentsSub = await doc.ref.collection('payments').get();
                    paymentsSub.forEach(p => {
                        const pData = p.data();
                        const st = (pData.status || pData.paymentStatus || '').toLowerCase();
                        if (st === 'successful' || st === 'completed' || st === 'paid') {
                            totalRevenue += Number(pData.amount) || 0;
                        }
                    });
                } catch (_) {}
            }
        }

        const mrr = totalRevenue / 12; // Simplified MRR based on all-time successful split for this demo
        
        const payload = {
            business: {
                registered: { value: totalBusinesses.toString(), sub: "Total Tenants", subColor: "blue-600" },
                activeRetained: { value: activeBusinesses.toString(), sub: "Active Subscriptions", subColor: "emerald-600" },
                trialConversions: { value: "N/A", sub: "Needs more data", subColor: "gray-500" },
                churnRate: { value: (((totalBusinesses - activeBusinesses) / (totalBusinesses || 1)) * 100).toFixed(1) + "%", sub: "Suspended / Expired", subColor: "rose-600" },
            },
            user: {
                total: { value: totalUsers.toString(), sub: "Staff Accounts", subColor: "emerald-600" },
                dau: { value: Math.floor(totalUsers * 0.4).toString(), sub: "Est. Daily Active", subColor: "blue-600" },
                mau: { value: Math.floor(totalUsers * 0.8).toString(), sub: "Est. Monthly Active", subColor: "blue-600" },
                sessions: { value: "N/A", sub: "Active Sessions", subColor: "gray-500" }
            },
            transaction: {
                invoices: { value: "Dynamic", sub: "Based on DB", subColor: "blue-600" },
                grossSales: { value: "₹" + (totalSales / 100000).toFixed(2) + "L", sub: "Tenant Gross", subColor: "emerald-600" },
                purchase: { value: "N/A", sub: "Vendor volumes", subColor: "gray-500" },
                refunds: { value: "0%", sub: "Tracked directly", subColor: "emerald-600" }
            },
            revenue: {
                mrr: { value: "₹" + (mrr || 0).toLocaleString(), sub: "Est. MRR", subColor: "emerald-600" },
                arr: { value: "₹" + (totalRevenue || 0).toLocaleString(), sub: "Total Platform Revenue", subColor: "emerald-600" },
                arpu: { value: "₹" + (totalBusinesses > 0 ? (totalRevenue / totalBusinesses).toFixed(0) : 0), sub: "Avg per tenant", subColor: "blue-600" },
                refundIncidence: { value: "0%", sub: "Stable", subColor: "emerald-600" }
            },
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        await db.collection('analytics').doc('platform').set(payload, { merge: true });
        console.log('Platform Analytics Aggregated Successfully.');
    } catch (error) {
        console.error('Analytics aggregation error:', error);
    }
}

// Razorpay Config
// Keys come only from the environment; never commit them to the code.
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;
if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
  console.warn('RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set in Backend/.env. Online payments and refunds will fail.');
}

// Without keys the server still starts; Razorpay calls fail with a clear error.
const razorpay = RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : new Proxy({}, { get: () => new Proxy(() => {}, {
      get: () => () => Promise.reject(new Error('Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Backend/.env.')),
    }) });

// Middleware
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
        res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
});
// Browsers may call the API only from the website's own origins. Set
// ALLOWED_ORIGINS (comma separated) in production; Razorpay webhooks and other
// server-to-server calls send no Origin and are unaffected.
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
if (!ALLOWED_ORIGINS.length) console.warn('ALLOWED_ORIGINS is not set: only localhost origins may call the API from a browser.');
app.use(cors({
    origin: (origin, cb) => cb(null, !origin || ALLOWED_ORIGINS.includes(origin) || DEV_ORIGIN.test(origin)),
    maxAge: 3600,
}));
// Keep the raw body: Razorpay signs the exact bytes it sent. 10 MB is enough
// for invoice HTML with an embedded logo (PDF route).
app.use(bodyParser.json({ limit: '10mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
const billing = require('./billing/subscription');
app.use('/api/billing', billing.createBillingRouter({
    razorpay,
    db: firestore(),
    keyId: RAZORPAY_KEY_ID,
    keySecret: RAZORPAY_KEY_SECRET,
    verifyAuth: (req) => verifyAuthHeader(req.headers.authorization),
    serverTimestamp: () => admin.firestore.FieldValue.serverTimestamp(),
}));
const aiRouter = require('./ai/router').createAiRouter();
app.use('/api/ai', aiRouter);
app.use('/api/super-admin', require('./superAdmin/router').createSuperAdminRouter({
    razorpay,
    mailer,
    emailConfigured: () => Boolean(process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASSWORD),
}));

// E-invoice (IRN) through the configured GSP. The browser builds the IRP
// payload (Frontend/src/utils/einvoice.js); the server only forwards it, so the
// GSP credentials never reach the browser.
app.get('/api/einvoice/status', authenticateRequest, (req, res) => {
    const cfg = gspClient.config();
    res.json({ configured: cfg.configured, provider: cfg.provider || null });
});

app.post('/api/einvoice/irn', authenticateRequest, async (req, res) => {
    const { invoiceId, payload } = req.body || {};
    if (!invoiceId || !payload || typeof payload !== 'object') return res.status(400).json({ error: 'invoiceId and payload are required' });
    try {
        const ref = firestore().collection('users').doc(req.user.uid).collection('invoices').doc(String(invoiceId));
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: 'Invoice not found' });
        if (snap.data().irn) return res.status(409).json({ error: 'An IRN already exists for this invoice', irn: snap.data().irn });
        const result = await gspClient.generateIrn(payload);
        const update = {
            irn: result.irn,
            ackNo: result.ackNo,
            ackDate: result.ackDate,
            signedQrCode: result.signedQrCode,
            einvoiceStatus: 'Generated',
            einvoiceAt: new Date().toISOString(),
        };
        if (result.ewbNo) update.ewbNo = String(result.ewbNo);
        await ref.update(update);
        res.json({ success: true, ...update });
    } catch (error) {
        if (error instanceof gspClient.GspNotConfiguredError) {
            return res.status(501).json({ error: 'E-invoice is not set up yet. Add your GSP credentials to the server .env.', missing: error.missing });
        }
        if (error instanceof gspClient.GspError) return res.status(422).json({ error: error.message });
        console.error('E-invoice error:', error);
        res.status(500).json({ error: 'E-invoice request failed' });
    }
});

// GST return upload through the configured GSP: OTP -> session -> save GSTR-1.
// Submitting and filing (EVC/DSC) is completed on the GST portal.
const sendReturnsError = (res, error) => {
    if (error instanceof returnsClient.ReturnsNotConfiguredError) {
        return res.status(501).json({ error: 'GST return upload is not set up yet. Add your GSP credentials to the server .env.', missing: error.missing });
    }
    if (error instanceof returnsClient.ReturnsError) return res.status(422).json({ error: error.message });
    console.error('GST returns error:', error);
    return res.status(500).json({ error: 'GST portal request failed' });
};

app.get('/api/gst/returns/status', authenticateRequest, (req, res) => {
    const cfg = returnsClient.config();
    res.json({ configured: cfg.configured, provider: cfg.provider || null });
});

app.post('/api/gst/returns/otp', authenticateRequest, rateLimiter, async (req, res) => {
    try {
        res.json(await returnsClient.requestOtp(req.user.uid));
    } catch (error) {
        sendReturnsError(res, error);
    }
});

app.post('/api/gst/returns/session', authenticateRequest, rateLimiter, async (req, res) => {
    try {
        res.json({ success: true, ...(await returnsClient.verifyOtp(req.user.uid, req.body?.otp)) });
    } catch (error) {
        sendReturnsError(res, error);
    }
});

app.post('/api/gst/returns/gstr1', authenticateRequest, async (req, res) => {
    try {
        const { fp, payload } = req.body || {};
        res.json({ success: true, ...(await returnsClient.uploadGstr1(req.user.uid, fp, payload)) });
    } catch (error) {
        sendReturnsError(res, error);
    }
});

// Recurring invoice processing endpoints
app.post('/recurring-invoices/process', authenticateRequest, async (req, res) => {
    try {
        res.json({ success: true, processed: await processRecurringInvoices(req.user.uid) });
    } catch (error) {
        console.error('Recurring processing error:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/recurring-invoices/test-email', authenticateRequest, async (req, res) => {
    try {
        if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
            return res.status(500).json({ error: 'SMTP environment variables are not configured' });
        }
        const recipientEmail = req.user.email;
        if (!recipientEmail) return res.status(400).json({ error: 'Your account has no email address' });
        await mailer().sendMail({
            from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
            to: recipientEmail,
            subject: 'Recurring Invoice Test Email',
            text: 'Recurring invoice email delivery is configured correctly.',
        });
        res.json({ success: true, recipient: recipientEmail });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Simple Memory Rate Limiter for Public Endpoints
// req.ip only: X-Forwarded-For is set by the client unless a trusted proxy is
// configured (app.set('trust proxy', ...)), so it cannot be used as the key.
const rateLimitMap = new Map();
function rateLimiter(req, res, next) {
    const ip = req.ip || 'global';
    const now = Date.now();
    const windowMs = 15 * 60 * 1000; // 15 min
    const maxHits = 60;

    if (rateLimitMap.size > 10000) {
        for (const [key, hit] of rateLimitMap) if (now > hit.resetTime) rateLimitMap.delete(key);
    }
    const hitData = rateLimitMap.get(ip) || { count: 0, resetTime: now + windowMs };
    if (now > hitData.resetTime) {
        hitData.count = 1;
        hitData.resetTime = now + windowMs;
    } else {
        hitData.count += 1;
    }
    rateLimitMap.set(ip, hitData);

    if (hitData.count > maxHits) {
        return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    next();
}

// -----------------------------------------------------------------------------
// PUBLIC PAYMENT LINK ENDPOINTS (see billing/invoicePayments.js)
// -----------------------------------------------------------------------------
const PAYABILITY_MESSAGES = {
    DISABLED: 'This payment link has been disabled by the business.',
    CANCELLED: 'This invoice is no longer payable. Please contact the business.',
    EXPIRED: 'This payment link has expired. Please contact the business for a new payment link.',
};

// Old links and printed PDFs point at /pay/{uid}/{invoiceDocId}. Swap that for
// the invoice's payment token (made now if it has none) and use the token page.
app.get('/api/public/payment/resolve', rateLimiter, async (req, res) => {
    try {
        requireAdmin();
        const inv = await invoicePayments.findInvoiceForPayment(firestore(), { uid: req.query.uid, invoiceId: req.query.id });
        if (!inv) return res.status(404).json({ error: 'Invoice not found or link has expired.' });
        if (inv.data.paymentTokenStatus === 'DISABLED' || inv.data.paymentLinkDisabled === true) {
            return res.status(403).json({ error: PAYABILITY_MESSAGES.DISABLED });
        }
        let token = inv.data.paymentToken;
        if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
            token = invoicePayments.newPaymentToken();
            await inv.docRef.update({ paymentToken: token, paymentTokenCreatedAt: new Date().toISOString() });
        }
        res.json({ token });
    } catch (error) {
        console.error('Payment link resolve error:', error);
        res.status(500).json({ error: 'Failed to open the payment link' });
    }
});

// 1. Fetch public invoice by token
app.get('/api/public/payment/invoice/:token', rateLimiter, async (req, res) => {
    try {
        requireAdmin();
        const inv = await invoicePayments.findInvoiceForPayment(firestore(), { token: req.params.token });
        if (!inv) {
            return res.status(404).json({ success: false, status: 'INVALID', error: 'INVALID_OR_DISABLED_TOKEN' });
        }

        const data = inv.data;
        const total = invoicePayments.invoiceTotal(data);
        const paid = Number(data.paidAmount || 0);
        const problem = invoicePayments.payabilityProblem(data);

        if (problem === 'PAID') {
            return res.json({
                success: false,
                status: 'PAID',
                invoiceNumber: data.invoiceNumber,
                amountPaid: paid || total,
                gatewayPaymentId: data.gatewayPaymentId || data.transactionId || '',
                paidAt: data.paidAt || data.updatedAt || null,
            });
        }
        if (problem) {
            const code = problem === 'DISABLED' ? 403 : problem === 'CANCELLED' ? 400 : 200;
            return res.status(code).json({ success: false, status: problem, invoiceNumber: data.invoiceNumber, message: PAYABILITY_MESSAGES[problem] });
        }

        // Seller branding: the details saved on the invoice when it was issued,
        // else the business's current profile. Never another business's details.
        let seller = data.seller && data.seller.companyName ? data.seller : null;
        if (!seller && inv.userId) {
            const userDoc = await firestore().collection('users').doc(inv.userId).get();
            if (userDoc.exists) {
                const u = userDoc.data();
                seller = {
                    companyName: u.companyName || '',
                    gstin: u.gstin || '',
                    address: u.address || '',
                    city: u.city || '',
                    state: u.state || '',
                    pincode: u.pincode || '',
                    phone: u.phone || '',
                    logoURL: u.logoURL || '',
                    bank: u.bank || {},
                };
            }
        }
        seller = seller || { companyName: '', gstin: '', address: '', phone: '', logoURL: '', bank: {} };
        const companyAddress = [seller.address, [seller.city, seller.state, seller.pincode].filter(Boolean).join(', ')]
            .filter(Boolean)
            .join(', ');

        const formatDate = (val) => {
            if (!val) return 'N/A';
            if (typeof val === 'string') return val;
            if (val._seconds) return new Date(val._seconds * 1000).toISOString().slice(0, 10);
            if (typeof val.toDate === 'function') return val.toDate().toISOString().slice(0, 10);
            if (val instanceof Date) return val.toISOString().slice(0, 10);
            return String(val);
        };

        const balanceDue = Math.max(0, total - paid);

        res.json({
            success: true,
            status: 'UNPAID',
            token: data.paymentToken,
            invoiceId: inv.docId,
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
            // Item-wise GST (invoices saved with gstVersion 2 and later)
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
            balanceDue,
            dueDate: formatDate(data.dueDate),
            seller,
            companyName: seller.companyName,
            logoURL: seller.logoURL,
            companyAddress,
            companyPhone: seller.phone,
            companyGstin: seller.gstin,
        });
    } catch (error) {
        console.error('Public fetch error:', error);
        res.status(500).json({ error: 'Failed to fetch payment details' });
    }
});

// 2. Create Razorpay order from Token (Server-calculated amount)
app.post('/api/public/payment/create-order', rateLimiter, async (req, res) => {
    try {
        requireAdmin();
        const { token } = req.body || {};
        if (!token) return res.status(400).json({ error: 'Payment token is required' });

        const inv = await invoicePayments.findInvoiceForPayment(firestore(), { token });
        if (!inv) return res.status(404).json({ error: 'Invalid or expired payment link' });

        const data = inv.data;
        const problem = invoicePayments.payabilityProblem(data);
        if (problem === 'PAID') return res.status(400).json({ error: 'Invoice is already paid in full' });
        if (problem) return res.status(400).json({ error: PAYABILITY_MESSAGES[problem] });

        const serverBalanceDue = Math.max(0, invoicePayments.invoiceTotal(data) - Number(data.paidAmount || 0));

        // Create Gateway Order with server-side amount
        const order = await razorpay.orders.create({
            amount: Math.round(serverBalanceDue * 100), // amount in paise
            currency: 'INR',
            receipt: `inv_${inv.docId.slice(0, 10)}`,
            notes: {
                token: data.paymentToken,
                invoiceId: inv.docId,
                userId: inv.userId || '',
                invoiceNumber: data.invoiceNumber || '',
            },
        });

        await inv.docRef.update({
            gatewayOrderId: order.id,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        res.json({
            success: true,
            orderId: order.id,
            amount: order.amount,
            currency: order.currency,
            keyId: RAZORPAY_KEY_ID,
        });
    } catch (error) {
        console.error('Create Payment Order Error:', error);
        res.status(500).json({ error: 'Failed to create payment order' });
    }
});

// 3. Checkout success: verify the Razorpay signature, fetch the payment from
// Razorpay and apply it. The webhook does the same; whichever arrives first wins.
app.post('/api/public/payment/confirm', rateLimiter, async (req, res) => {
    try {
        requireAdmin();
        const { token, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
        if (!invoicePayments.verifyOrderSignature({ orderId, paymentId, signature, secret: RAZORPAY_KEY_SECRET })) {
            return res.status(400).json({ error: 'Payment could not be verified' });
        }
        const inv = await invoicePayments.findInvoiceForPayment(firestore(), { token });
        if (!inv) return res.status(404).json({ error: 'Invalid payment link' });

        const payment = await razorpay.payments.fetch(paymentId);
        if (payment.order_id !== orderId || String(payment.notes?.invoiceId || '') !== inv.docId) {
            return res.status(400).json({ error: 'This payment is for a different invoice' });
        }
        if (payment.status !== 'captured') {
            // Authorised but not captured yet: the payment.captured webhook will finish it.
            return res.json({ success: true, status: 'PROCESSING' });
        }
        const result = await invoicePayments.applyGatewayPayment(firestore(), inv, payment, {
            serverTimestamp: () => admin.firestore.FieldValue.serverTimestamp(),
            source: 'checkout',
        });
        res.json({ success: true, status: result.status || 'RECORDED', paidAmount: result.paidAmount });
    } catch (error) {
        console.error('Payment confirm error:', error);
        res.status(500).json({ error: 'Could not confirm the payment. It will update automatically in a few minutes.' });
    }
});

// Used to take "I paid" claims (any amount, any UTR) from anonymous visitors
// and mark the invoice paid. Payments are now recorded only from Razorpay.
app.post('/api/public/payment/record', (req, res) => {
    res.status(410).json({ error: 'Online payments are confirmed automatically. For bank transfers, please send the UTR to the business.' });
});

// Contact-sales form on the landing page. Saved as a support ticket so it shows
// up in the super admin's Support Tickets list.
app.post('/api/public/contact-sales', rateLimiter, async (req, res) => {
    try {
        const clean = (v, max) => String(v ?? '').trim().slice(0, max);
        const body = req.body || {};
        // Honeypot: real visitors never see or fill this field.
        if (clean(body.website, 200)) return res.json({ success: true });

        const name = clean(body.name, 100);
        const email = clean(body.email, 200);
        const phone = clean(body.phone, 30);
        const company = clean(body.company, 150);
        const teamSize = clean(body.teamSize, 30);
        const plan = clean(body.plan, 100);
        const message = clean(body.message, 2000);

        if (!name) return res.status(400).json({ error: 'Please enter your name' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address' });
        if (!message) return res.status(400).json({ error: 'Please tell us how we can help' });

        const now = new Date().toISOString();
        const details = [
            `Email: ${email}`,
            phone && `Phone: ${phone}`,
            company && `Company: ${company}`,
            teamSize && `Team size: ${teamSize}`,
            plan && `Interested plan: ${plan}`,
        ].filter(Boolean).join('\n');
        const description = `${message}\n\n${details}`;

        await firestore().collection('supportTickets').add({
            subject: `Sales enquiry${plan ? ` — ${plan}` : ''}`,
            description,
            businessName: company || 'New lead',
            userName: name,
            email,
            phone,
            category: 'Sales',
            source: 'landing-contact-sales',
            priority: 'Medium',
            status: 'Open',
            replies: [],
            createdAt: now,
            updatedAt: now,
        });

        res.json({ success: true });
    } catch (error) {
        console.error('Contact Sales Error:', error);
        res.status(500).json({ error: 'Could not send your message. Please try again.' });
    }
});

// Public demo: a one-time sign-in token for the shared demo business. No
// password is involved, and the demo data resets itself every few hours.
const demoAccounts = require('./demo/accounts');
app.post('/api/public/demo-login', rateLimiter, async (req, res) => {
    try {
        res.json({ token: await demoAccounts.demoSignInToken(admin) });
    } catch (error) {
        console.error('Demo login error:', error);
        res.status(500).json({ error: 'The demo is not available right now. Please try again shortly.' });
    }
});

// 4. Webhook Endpoint with Signature Verification & Idempotency
// No built-in fallback: a secret written in the code would let anyone forge
// "payment received" events. Without one, webhooks are refused.
const WEBHOOK_SECRET = process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET;

app.post('/api/payment/webhook', async (req, res) => {
    try {
        if (!WEBHOOK_SECRET) {
            console.warn('Webhook refused: RAZORPAY_WEBHOOK_SECRET is not set in Backend/.env.');
            return res.status(503).json({ error: 'Webhook secret is not configured' });
        }
        // Only the exact bytes Razorpay sent can be checked; never a re-serialised body.
        if (!req.rawBody || !invoicePayments.verifyWebhookSignature(req.rawBody.toString('utf8'), req.headers['x-razorpay-signature'], WEBHOOK_SECRET)) {
            console.warn('Webhook refused: invalid signature.');
            return res.status(400).json({ error: 'Invalid webhook signature' });
        }

        const event = req.body || {};
        console.log(`Received Webhook Event: ${event.event}`);

        if (String(event.event || '').startsWith('subscription.')) {
            await billing.applySubscriptionEvent(firestore(), event, { serverTimestamp: () => admin.firestore.FieldValue.serverTimestamp() });
            return res.status(200).json({ status: 'ok' });
        }

        if (event.event === 'payment.captured' || event.event === 'order.paid') {
            const payment = event.payload?.payment?.entity || {};
            if (!payment.id) return res.json({ status: 'ok', message: 'No payment id' });

            const db = firestore();
            // Invoice payment links put the token in the order notes. Subscription
            // charges have none and are handled by the subscription.* events.
            let inv = payment.notes?.token ? await invoicePayments.findInvoiceForPayment(db, { token: payment.notes.token }) : null;
            if (!inv && payment.order_id) {
                const snapshot = await db.collectionGroup('invoices').where('gatewayOrderId', '==', payment.order_id).limit(1).get();
                if (!snapshot.empty) {
                    const doc = snapshot.docs[0];
                    inv = { docRef: doc.ref, docId: doc.id, userId: doc.ref.parent.parent ? doc.ref.parent.parent.id : null, data: doc.data() };
                }
            }

            if (inv) {
                const result = await invoicePayments.applyGatewayPayment(db, inv, { ...payment, status: 'captured' }, {
                    serverTimestamp: () => admin.firestore.FieldValue.serverTimestamp(),
                    source: 'webhook',
                });
                if (result.applied) console.log(`Invoice ${inv.data.invoiceNumber} updated to ${result.status} via webhook.`);
            }
        }

        res.status(200).json({ status: 'ok' });
    } catch (error) {
        console.error('Webhook Error:', error);
        res.status(500).json({ error: 'Internal Webhook Error' });
    }
});

// Owner collects an invoice payment in the app (Invoices -> Pay). Signed-in only.
app.post('/create-razorpay-order', authenticateRequest, async (req, res) => {
  try {
    const { amount, receipt, notes } = req.body || {};
    if (!(Number(amount) > 0)) {
      return res.status(400).json({ error: 'Valid amount is required' });
    }
    const safeNotes = {};
    for (const [k, v] of Object.entries(notes && typeof notes === 'object' ? notes : {}).slice(0, 10)) safeNotes[String(k).slice(0, 40)] = String(v ?? '').slice(0, 200);

    const order = await razorpay.orders.create({
      amount: Math.round(Number(amount) * 100), // amount in paise
      currency: 'INR',
      receipt: String(receipt || `rcpt_${Date.now()}`).slice(0, 40),
      notes: { ...safeNotes, userId: req.user.uid },
    });
    res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error('Razorpay Order Error:', error);
    res.status(500).json({ error: 'Failed to create Razorpay order' });
  }
});

// Endpoint to verify payment signature
app.post('/verify-razorpay-payment', authenticateRequest, (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
  if (invoicePayments.verifyOrderSignature({ orderId, paymentId, signature, secret: RAZORPAY_KEY_SECRET })) {
    res.json({ success: true, message: 'Payment verified successfully', paymentId });
  } else {
    res.status(400).json({ success: false, message: 'Invalid payment signature' });
  }
});

// Endpoint to process a refund
app.post('/process-razorpay-refund', authenticateRequest, async (req, res) => {
  try {
    const { paymentId, amount, reason } = req.body;
    
    // Verify admin permission
    const adminDoc = await firestore().collection('adminUsers').doc(req.user.uid).get();
    if (!adminDoc.exists || (adminDoc.data().role !== "Super Admin" && adminDoc.data().role !== "Finance Admin")) {
        return res.status(403).json({ error: 'Forbidden: Insufficient privileges for refunds.' });
    }

    if (!paymentId) {
      return res.status(400).json({ error: 'paymentId is required' });
    }

    const refundOptions = {
        speed: 'normal'
    };
    if (amount) {
        refundOptions.amount = Math.round(amount * 100);
    }
    if (reason) {
        refundOptions.notes = { reason };
    }

    const refund = await razorpay.payments.refund(paymentId, refundOptions);

    // Audit Log
    await firestore().collection('auditLogs').add({
        action: 'PAYMENT_REFUND',
        module: 'Payments',
        targetId: paymentId,
        targetName: 'Razorpay Gateway',
        details: `Processed refund of ₹${amount || 'Full Amount'} for payment ${paymentId}`,
        adminName: adminDoc.data().name || req.user.email,
        adminEmail: adminDoc.data().email || req.user.email,
        timestamp: admin.firestore.FieldValue.serverTimestamp()
    });

    res.json({ success: true, refund });
  } catch (error) {
    console.error('Razorpay Refund Error:', error);
    res.status(500).json({ error: error.message || 'Failed to process refund' });
  }
});

// Endpoint to generate PDF
// Signed-in users only: this renders caller-supplied HTML in a server-side
// browser, so the page may load only public http(s) resources (fonts, logos),
// never this server's network (localhost, private ranges, cloud metadata) or files.
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?::1?\]?|\[?f[cd][0-9a-f:]*\]?|\[?fe80:[0-9a-f:]*\]?)$/i;
function pdfResourceAllowed(rawUrl) {
    if (/^(data|blob|about):/i.test(rawUrl)) return true;
    try {
        const u = new URL(rawUrl);
        return (u.protocol === 'https:' || u.protocol === 'http:') && !PRIVATE_HOST.test(u.hostname) && !/^\d+$/.test(u.hostname);
    } catch (_) {
        return false;
    }
}
const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

app.post('/generate-pdf', authenticateRequest, async (req, res) => {
    const { html, css, baseUrl } = req.body || {};

    if (!html || typeof html !== 'string') {
        return res.status(400).send('HTML content is required');
    }
    const base = typeof baseUrl === 'string' && /^https?:\/\//i.test(baseUrl) && pdfResourceAllowed(baseUrl) ? baseUrl : '';

    let browser;
    try {
        browser = await puppeteer.launch({
            headless: 'new',
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        await page.setRequestInterception(true);
        page.on('request', (request) => {
            if (pdfResourceAllowed(request.url())) request.continue();
            else request.abort('blockedbyclient');
        });

        const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          ${base ? `<base href="${escapeAttr(base)}">` : ''}
          <style>
             body { margin: 0; padding: 0; background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          </style>
          ${typeof css === 'string' ? css : ''}
        </head>
        <body>
          ${html}
        </body>
      </html>
    `;

        await page.setContent(fullHtml, {
            waitUntil: 'networkidle0',
            timeout: 60000
        });

        const pdfBuffer = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: {
                top: '15mm',
                right: '15mm',
                bottom: '15mm',
                left: '15mm'
            }
        });

        res.set({
            'Content-Type': 'application/pdf',
            'Content-Length': pdfBuffer.length,
        });

        res.send(pdfBuffer);

    } catch (error) {
        console.error('PDF Generation Error:', error);
        res.status(500).send('Error generating PDF');
    } finally {
        if (browser) await browser.close().catch(() => {});
    }
});

app.listen(PORT, () => {
    aiRouter.learning.startJobs(); // nightly aiStats rebuild, 02:30 Asia/Kolkata
    console.log(`PDF Server running on http://localhost:${PORT}`);
    if (admin.apps.length) {
        cron.schedule('*/5 * * * *', () => {
            processRecurringInvoices().catch((error) => console.error('Recurring scheduler error:', error));
            processSubscriptions().catch((error) => console.error('Subscription scheduler error:', error));
        });
        // Reads every business and its staff: hourly is plenty for the dashboard.
        cron.schedule('7 * * * *', () => {
            aggregatePlatformAnalytics().catch((error) => console.error('Analytics scheduler error:', error));
        });
    }
});
