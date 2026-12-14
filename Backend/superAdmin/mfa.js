// Two-factor sign-in for platform admins (authenticator app codes).
//
// 1. The admin signs in with email + password (a normal Firebase session).
// 2. POST /2fa/status  says whether they are an admin and whether a secret is set up.
// 3. POST /2fa/enroll  (first time only) creates a secret to add to an authenticator app.
// 4. POST /2fa/verify  checks the 6-digit code and returns a Firebase custom token
//    carrying adminMfa / adminMfaAt claims. The browser signs in with it.
//
// firestore.rules (isAdmin) and requirePlatformAdmin both require those claims,
// so a password alone no longer opens the admin portal or admin data.
// Secrets live in adminSecrets/{uid}, which no client can read or write.
const admin = require('firebase-admin');
const totp = require('../auth/totp');
const { verifyAuthHeader, AuthError } = require('../auth/verifyToken');

const MFA_SESSION_MS = 12 * 60 * 60 * 1000; // keep in step with firestore.rules
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

function hasFreshAdminMfa(claims, nowMs = Date.now()) {
  if (!claims || claims.adminMfa !== true) return false;
  const at = Number(claims.adminMfaAt || 0) * 1000;
  return at > 0 && nowMs < at + MFA_SESSION_MS;
}

// Password session + active adminUsers doc; MFA not required yet.
async function identifyAdmin(req, db, verifyHeader = verifyAuthHeader) {
  const identity = await verifyHeader(req.headers.authorization);
  const snap = await db.collection('adminUsers').doc(identity.uid).get();
  if (!snap.exists || snap.data().status === 'Suspended') {
    throw new AuthError(403, 'Platform admin access required.', 'NOT_ADMIN');
  }
  return { identity, adminData: snap.data() };
}

function sendError(res, err) {
  if (err instanceof AuthError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error('Admin 2FA error:', err);
  return res.status(500).json({ error: 'Two-factor check failed. Please try again.' });
}

function addMfaRoutes(router, { db = () => admin.firestore(), auth = () => admin.auth(), now = () => Date.now(), verifyHeader = verifyAuthHeader } = {}) {
  router.post('/2fa/status', async (req, res) => {
    try {
      const { identity, adminData } = await identifyAdmin(req, db(), verifyHeader);
      const secret = await db().collection('adminSecrets').doc(identity.uid).get();
      return res.json({
        isAdmin: true,
        enrolled: secret.exists && secret.data().confirmed === true,
        name: adminData.name || '',
        role: adminData.role || '',
      });
    } catch (err) {
      return sendError(res, err);
    }
  });

  // Only while no confirmed secret exists. Re-running before confirming replaces
  // the unconfirmed secret. Once confirmed, only a Super Admin can reset it.
  router.post('/2fa/enroll', async (req, res) => {
    try {
      const { identity } = await identifyAdmin(req, db(), verifyHeader);
      const ref = db().collection('adminSecrets').doc(identity.uid);
      const secret = totp.generateSecret();
      const created = await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists && snap.data().confirmed === true) return false;
        tx.set(ref, { secret, confirmed: false, failedAttempts: 0, lockedUntil: 0, lastStep: -1, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        return true;
      });
      if (!created) return res.status(409).json({ error: 'Two-factor sign-in is already set up for this account. Ask a Super Admin to reset it.' });
      return res.json({ secret, otpauthUrl: totp.otpauthUrl({ secret, account: identity.email || identity.uid }) });
    } catch (err) {
      return sendError(res, err);
    }
  });

  router.post('/2fa/verify', async (req, res) => {
    try {
      const { identity } = await identifyAdmin(req, db(), verifyHeader);
      const ref = db().collection('adminSecrets').doc(identity.uid);
      const code = String(req.body?.code || '');
      const result = await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return { status: 400, error: 'Set up two-factor sign-in first.' };
        const data = snap.data();
        const nowMs = now();
        if (Number(data.lockedUntil || 0) > nowMs) {
          return { status: 429, error: 'Too many wrong codes. Try again in 15 minutes.' };
        }
        const step = totp.verifyCode(data.secret, code, { nowMs, afterStep: Number(data.lastStep ?? -1) });
        if (step === null) {
          const failedAttempts = Number(data.failedAttempts || 0) + 1;
          const locked = failedAttempts >= MAX_FAILURES;
          tx.update(ref, { failedAttempts: locked ? 0 : failedAttempts, lockedUntil: locked ? nowMs + LOCK_MS : 0 });
          return { status: 401, error: locked ? 'Too many wrong codes. Try again in 15 minutes.' : 'That code is not correct. Check your authenticator app.' };
        }
        tx.update(ref, { confirmed: true, lastStep: step, failedAttempts: 0, lockedUntil: 0, lastVerifiedAt: admin.firestore.FieldValue.serverTimestamp() });
        return { status: 200 };
      });
      if (result.status !== 200) {
        await db().collection('loginActivity').add({
          admin: identity.email, result: 'Failed (2FA)', ip: req.ip || '', timestamp: admin.firestore.FieldValue.serverTimestamp(),
        }).catch(() => {});
        return res.status(result.status).json({ error: result.error });
      }
      const customToken = await auth().createCustomToken(identity.uid, {
        adminMfa: true,
        adminMfaAt: Math.floor(now() / 1000),
      });
      return res.json({ customToken });
    } catch (err) {
      return sendError(res, err);
    }
  });
}

module.exports = { addMfaRoutes, hasFreshAdminMfa, MFA_SESSION_MS };
