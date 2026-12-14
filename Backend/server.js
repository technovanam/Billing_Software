require('dotenv').config();
const express = require('express');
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
const PORT = Number(process.env.PORT || 5000);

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
// Recurring-invoice notices go to each business's own email (profile email,
// else the owner's sign-in email), never to one shared address.
async function businessEmail(userId, profile = {}) {
    const fromProfile = String(profile.email || '').trim();
    if (fromProfile) return fromProfile;
    try {
        return (await admin.auth().getUser(userId)).email || '';
    } catch (_) {
        return '';
    }
}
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

async function sendRecurringEmail(invoice, profile, recipientEmail) {
    if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
        console.warn('Recurring email skipped: SMTP environment variables are not configured.');
        return;
    }
    if (!recipientEmail) {
        console.warn(`Recurring email skipped for ${invoice.invoiceNumber}: the business has no email address.`);
        return;
    }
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
        const ownerEmail = await businessEmail(userId, sellerProfile);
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
            const customerSnap = profile.customerId ? await userRef.collection('customers').doc(profile.customerId).get() : null;
            const customer = customerSnap && customerSnap.exists ? { id: customerSnap.id, ...customerSnap.data() } : profile.client || null;
            const buildInvoice = (invoiceNumber) => ({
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
                paymentToken: crypto.randomBytes(16).toString('hex'),
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            // Same financial-year series as invoices made by hand ("008/2026-27").
            // The number is claimed in users/{uid}/invoiceNumbers together with
            // the invoice, so it can never clash with one made at the same time.
            let invoice = null;
            for (let attempt = 0; attempt < 25 && !invoice; attempt++) {
                const invoiceNumber = gstLib.nextInvoiceNumber(existingInvoices, new Date(profile.nextRunDate));
                existingInvoices.push({ invoiceNumber });
                const candidate = buildInvoice(invoiceNumber);
                const claimRef = userRef.collection('invoiceNumbers').doc(String(invoiceNumber).replace(/\//g, '_'));
                const claimed = await db.runTransaction(async (tx) => {
                    if ((await tx.get(claimRef)).exists) return false;
                    tx.create(claimRef, { invoiceId: invoiceRef.id, invoiceNumber, createdAt: admin.firestore.FieldValue.serverTimestamp() });
                    tx.set(invoiceRef, candidate);
                    return true;
                });
                if (claimed) invoice = candidate;
            }
            if (!invoice) throw new Error(`Could not find a free invoice number for recurring profile ${doc.id}`);
            const { invoiceNumber } = invoice;
            const nextRunDate = addSchedule(new Date(profile.nextRunDate), profile.repeatEvery).toISOString().slice(0, 10);
            await doc.ref.update({ lastRunDate: profile.nextRunDate, nextRunDate, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
            await sendRecurringEmail(invoice, profile, ownerEmail).catch((e) => console.error('Recurring email failed:', e.message));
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
        // Firestore batches hold at most 500 writes; each change is 2 writes.
        const batches = [db.batch()];
        let writesInBatch = 0;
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
                if (writesInBatch >= 400) { batches.push(db.batch()); writesInBatch = 0; }
                const batch = batches[batches.length - 1];
                writesInBatch += 2;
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
            for (const b of batches) await b.commit();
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
// Behind a load balancer / reverse proxy set TRUST_PROXY (e.g. 1 = one hop) so
// req.ip is the visitor's address, not the proxy's (rate limits depend on it).
if (process.env.TRUST_PROXY) {
    const hops = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isInteger(hops) ? hops : process.env.TRUST_PROXY);
}
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
        'Cross-Origin-Resource-Policy': 'same-site',
    });
    next();
});

// Only the website's own origin(s) may call the API from a browser.
const FRONTEND_ORIGIN_LIST = String(process.env.FRONTEND_ORIGINS || 'http://localhost:5173,http://localhost:4173,http://localhost:8080')
    .split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors({
    origin: (origin, cb) => cb(null, !origin || FRONTEND_ORIGIN_LIST.includes(origin)),
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 3600,
}));

// Request bodies: 2 MB in general, 12 MB for PDF rendering (page HTML + CSS).
// rawBody keeps the exact bytes for the Razorpay webhook signature check.
const keepWebhookBytes = (req, res, buf) => {
    if (req.originalUrl.startsWith('/api/payment/webhook')) req.rawBody = buf;
};
const jsonSmall = bodyParser.json({ limit: '2mb', verify: keepWebhookBytes });
const jsonLarge = bodyParser.json({ limit: '12mb' });
app.use((req, res, next) => (req.path === '/generate-pdf' ? jsonLarge : jsonSmall)(req, res, next));

// Owner actions that cost money or reach outside systems (PDF, AI, e-invoice,
// GST portal, emails, card payments): the sign-in email must be verified, and
// a suspended business can still sign in and read or export its data, but not
// create or send anything.
async function requireWritableBusiness(req, res, next) {
    if (req.user?.email_verified !== true) {
        return res.status(403).json({ error: 'Please verify your email address first. Check your inbox for the link.', code: 'EMAIL_NOT_VERIFIED' });
    }
    try {
        const snap = await firestore().collection('users').doc(req.user.uid).get();
        if (snap.exists && snap.data().status === 'Suspended') {
            return res.status(402).json({ error: 'Your subscription has ended. Renew your plan to continue.', code: 'BUSINESS_SUSPENDED' });
        }
        return next();
    } catch (error) {
        console.error('Business status check failed:', error.message);
        return res.status(503).json({ error: 'Please try again in a moment.' });
    }
}

const aiRouter = require('./ai/router').createAiRouter();
app.use('/api/ai', authenticateRequest, requireWritableBusiness, aiRouter);
app.use('/api/super-admin', require('./superAdmin/router').createSuperAdminRouter({
    razorpay,
    mailer,
    emailConfigured: () => Boolean(process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASSWORD),
}));

// E-invoice (IRN) through the configured GSP. The browser builds the IRP
// payload (Frontend/src/utils/einvoice.js); the server only forwards it, so the
// GSP credentials never reach the browser.
// Each business's own e-invoice / GST portal login (gst/taxpayerCredentials.js).
const { createTaxpayerCredentials, CredentialsError } = require('./gst/taxpayerCredentials');
const taxpayerCreds = createTaxpayerCredentials({ db: firestore });
const sendCredentialsError = (res, error) => {
    if (error instanceof CredentialsError) return res.status(error.status).json({ error: error.message });
    console.error('GST credentials error:', error);
    return res.status(500).json({ error: 'Could not save the credentials.' });
};

app.get('/api/gst/credentials', authenticateRequest, async (req, res) => {
    try {
        res.json({
            ...(await taxpayerCreds.status(req.user.uid)),
            einvoiceConfigured: gspClient.config().configured,
            returnsConfigured: returnsClient.config().configured,
        });
    } catch (error) {
        sendCredentialsError(res, error);
    }
});
app.put('/api/gst/credentials/einvoice', authenticateRequest, requireWritableBusiness, async (req, res) => {
    try {
        await taxpayerCreds.saveEinvoice(req.user.uid, req.body || {});
        res.json({ success: true });
    } catch (error) {
        sendCredentialsError(res, error);
    }
});
app.put('/api/gst/credentials/gstr', authenticateRequest, requireWritableBusiness, async (req, res) => {
    try {
        await taxpayerCreds.saveGstr(req.user.uid, req.body || {});
        res.json({ success: true });
    } catch (error) {
        sendCredentialsError(res, error);
    }
});
app.delete('/api/gst/credentials/:kind', authenticateRequest, async (req, res) => {
    if (!['einvoice', 'gstr'].includes(req.params.kind)) return res.status(404).json({ error: 'Unknown credentials' });
    try {
        await taxpayerCreds.remove(req.user.uid, req.params.kind);
        res.json({ success: true });
    } catch (error) {
        sendCredentialsError(res, error);
    }
});

app.get('/api/einvoice/status', authenticateRequest, (req, res) => {
    const cfg = gspClient.config();
    res.json({ configured: cfg.configured, provider: cfg.provider || null });
});

app.post('/api/einvoice/irn', authenticateRequest, requireWritableBusiness, async (req, res) => {
    const { invoiceId, payload } = req.body || {};
    if (!invoiceId || !payload || typeof payload !== 'object') return res.status(400).json({ error: 'invoiceId and payload are required' });
    try {
        const ref = firestore().collection('users').doc(req.user.uid).collection('invoices').doc(String(invoiceId));
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: 'Invoice not found' });
        if (snap.data().irn) return res.status(409).json({ error: 'An IRN already exists for this invoice', irn: snap.data().irn });
        const taxpayer = await taxpayerCreds.einvoiceTaxpayer(req.user.uid);
        const result = await gspClient.generateIrn(payload, { taxpayer });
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
            return res.status(501).json({ error: 'E-invoice is not available on this server yet.', missing: error.missing });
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
        return res.status(501).json({ error: 'GST return upload is not available on this server yet.', missing: error.missing });
    }
    if (error instanceof returnsClient.ReturnsError) return res.status(422).json({ error: error.message });
    console.error('GST returns error:', error);
    return res.status(500).json({ error: 'GST portal request failed' });
};

app.get('/api/gst/returns/status', authenticateRequest, (req, res) => {
    const cfg = returnsClient.config();
    res.json({ configured: cfg.configured, provider: cfg.provider || null });
});

app.post('/api/gst/returns/otp', authenticateRequest, requireWritableBusiness, rateLimiter, async (req, res) => {
    try {
        res.json(await returnsClient.requestOtp(req.user.uid, { taxpayer: await taxpayerCreds.gstrTaxpayer(req.user.uid) }));
    } catch (error) {
        sendReturnsError(res, error);
    }
});

app.post('/api/gst/returns/session', authenticateRequest, requireWritableBusiness, rateLimiter, async (req, res) => {
    try {
        res.json({ success: true, ...(await returnsClient.verifyOtp(req.user.uid, req.body?.otp, { taxpayer: await taxpayerCreds.gstrTaxpayer(req.user.uid) })) });
    } catch (error) {
        sendReturnsError(res, error);
    }
});

app.post('/api/gst/returns/gstr1', authenticateRequest, requireWritableBusiness, async (req, res) => {
    try {
        const { fp, payload } = req.body || {};
        res.json({ success: true, ...(await returnsClient.uploadGstr1(req.user.uid, fp, payload, { taxpayer: await taxpayerCreds.gstrTaxpayer(req.user.uid) })) });
    } catch (error) {
        sendReturnsError(res, error);
    }
});

// Recurring invoice processing endpoints
app.post('/recurring-invoices/process', authenticateRequest, requireWritableBusiness, async (req, res) => {
    try {
        res.json({ success: true, processed: await processRecurringInvoices(req.user.uid) });
    } catch (error) {
        console.error('Recurring processing error:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/recurring-invoices/test-email', authenticateRequest, requireWritableBusiness, rateLimiter, async (req, res) => {
    try {
        if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
            return res.status(500).json({ error: 'SMTP environment variables are not configured' });
        }
        const profileSnap = await firestore().collection('users').doc(req.user.uid).get();
        const recipientEmail = await businessEmail(req.user.uid, profileSnap.exists ? profileSnap.data() : {});
        if (!recipientEmail) return res.status(400).json({ error: 'Add an email address to your business profile first.' });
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

// In-memory rate limit per client IP (60 requests / 15 min) for public and
// sensitive endpoints. It is per server process: with several instances, put
// a shared limiter (e.g. Redis, Cloud Armor, API gateway) in front as well.
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX = 60;
const rateLimitMap = new Map();
setInterval(() => {
    const now = Date.now();
    for (const [key, hit] of rateLimitMap) if (now > hit.resetTime) rateLimitMap.delete(key);
}, 60 * 1000).unref();
function rateLimiter(req, res, next) {
    const key = `${req.ip || req.socket?.remoteAddress || 'unknown'}|${req.baseUrl || ''}${req.route?.path || req.path}`;
    const now = Date.now();
    let hit = rateLimitMap.get(key);
    if (!hit || now > hit.resetTime) {
        hit = { count: 0, resetTime: now + RATE_WINDOW_MS };
        if (rateLimitMap.size > 100000) rateLimitMap.clear(); // memory guard under attack
        rateLimitMap.set(key, hit);
    }
    hit.count += 1;
    if (hit.count > RATE_MAX) {
        res.set('Retry-After', String(Math.ceil((hit.resetTime - now) / 1000)));
        return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    return next();
}

// Free trial + autopay subscriptions for businesses (billing/subscription.js).
const billing = require('./billing/subscription');
app.use('/api/billing', billing.createBillingRouter({
    razorpay,
    db: firestore(),
    keyId: RAZORPAY_KEY_ID,
    keySecret: RAZORPAY_KEY_SECRET,
    verifyAuth: (req) => verifyAuthHeader(req.headers.authorization),
    serverTimestamp: () => admin.firestore.FieldValue.serverTimestamp(),
}));

// Public payment links, Razorpay checkout and webhook (payments/publicPayments.js).
require('./payments/publicPayments').createPublicPayments({
    db: firestore,
    razorpay,
    keyId: RAZORPAY_KEY_ID,
    keySecret: RAZORPAY_KEY_SECRET,
    webhookSecret: process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET,
    rateLimiter,
    authenticateRequest: [authenticateRequest, requireWritableBusiness],
    // Signed subscription.* events from the same webhook keep plans in step
    onSubscriptionEvent: (event) => billing.applySubscriptionEvent(firestore(), event, { serverTimestamp: () => admin.firestore.FieldValue.serverTimestamp() }),
}).register(app);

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
        // Only the stage and the SDK error code (e.g. auth/insufficient-permission):
        // enough to diagnose, never the message, which can name accounts.
        const code = String(error.code || error.errorInfo?.code || 'unknown').slice(0, 80);
        res.status(500).json({ error: 'The demo is not available right now. Please try again shortly.', stage: error.demoStage || 'unknown', code });
    }
});

// Refunds: POST /api/super-admin/refunds (needs a 2FA admin session and the
// "Process Refund" permission; see superAdmin/router.js).

// PDF rendering (pdf/renderer.js): JavaScript off, network limited to the
// website's own origin(s) plus Firebase Storage and Google Fonts.
const pdfRenderer = require('./pdf/renderer').createPdfRenderer({
    allowedOrigins: FRONTEND_ORIGIN_LIST,
    extraHosts: String(process.env.PDF_ALLOWED_HOSTS || '').split(','),
    maxConcurrent: Number(process.env.PDF_MAX_CONCURRENT || 2),
    noSandbox: process.env.PUPPETEER_NO_SANDBOX === 'true',
});

app.post('/generate-pdf', authenticateRequest, requireWritableBusiness, async (req, res) => {
    const { html, css, baseUrl } = req.body || {};
    if (typeof html !== 'string' || !html) return res.status(400).send('HTML content is required');
    if (html.length > 5 * 1024 * 1024 || (css && (typeof css !== 'string' || css.length > 5 * 1024 * 1024))) {
        return res.status(413).send('Document is too large');
    }
    if (!pdfRenderer.userAllowed(req.user.uid)) return res.status(429).send('Too many PDFs. Please wait a minute.');
    try {
        const pdf = await pdfRenderer.render({ html, css, baseUrl });
        if (!pdf) return res.status(503).send('PDF service is busy. Please try again in a moment.');
        res.set({ 'Content-Type': 'application/pdf', 'Content-Length': pdf.length });
        return res.send(pdf);
    } catch (error) {
        console.error('PDF Generation Error:', error.message);
        return res.status(500).send('Error generating PDF');
    }
});

// Scheduled jobs, run by node-cron locally and by Cloud Scheduler on Firebase.
const jobs = {
    recurringInvoices: () => processRecurringInvoices(),
    subscriptions: () => processSubscriptions(),
    analytics: () => aggregatePlatformAnalytics(),
    aiNightly: () => aiRouter.learning.runNightly(),
};
module.exports = { app, jobs };

// `npm start` / `node server.js`: a normal Express server with in-process cron.
// On Firebase, index.js imports this file instead (no listen, no cron).
if (require.main === module) {
    app.listen(PORT, () => {
        aiRouter.learning.startJobs(); // nightly aiStats rebuild, 02:30 Asia/Kolkata
        console.log(`Bill AI backend running on http://localhost:${PORT}`);
        if (admin.apps.length && process.env.RUN_SCHEDULED_JOBS !== 'false') {
            // Each job scans every business, so they run no more often than needed.
            // With several server instances, run them on one instance only
            // (set RUN_SCHEDULED_JOBS=false on the others).
            cron.schedule('*/15 * * * *', () => {
                processRecurringInvoices().catch((error) => console.error('Recurring scheduler error:', error));
            });
            cron.schedule('7 * * * *', () => {
                processSubscriptions().catch((error) => console.error('Subscription scheduler error:', error));
                aggregatePlatformAnalytics().catch((error) => console.error('Analytics scheduler error:', error));
            });
        }
    });
}
