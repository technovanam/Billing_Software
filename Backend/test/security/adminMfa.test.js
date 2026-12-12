// Admin 2FA routes: enrolment, code check, replay, lockout, and that the
// custom token carries the claims firestore.rules require.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const totp = require('../../auth/totp');
const { addMfaRoutes } = require('../../superAdmin/mfa');
const { AuthError } = require('../../auth/verifyToken');
const { createFakeFirestore } = require('../helpers/fakeFirestore');

async function setup() {
  const db = createFakeFirestore();
  db.store.set('adminUsers/admin1', { role: 'Super Admin', name: 'Asha', status: 'Active' });
  db.store.set('adminUsers/gone1', { role: 'Support Admin', status: 'Suspended' });
  let nowMs = 1_800_000_000_000;
  const tokens = [];
  const verifyHeader = async (h) => {
    const uid = String(h || '').replace(/^Bearer\s+/, '');
    if (!uid) throw new AuthError(401, 'Sign in required.');
    return { uid, email: `${uid}@example.com`, claims: {} };
  };
  const auth = () => ({ createCustomToken: async (uid, claims) => { tokens.push({ uid, claims }); return `custom:${uid}`; } });
  const router = express.Router();
  addMfaRoutes(router, { db: () => db, auth, now: () => nowMs, verifyHeader });
  const app = express();
  app.use(express.json());
  app.use('/api/super-admin', router);
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api/super-admin/2fa`;
  const call = async (action, uid, body = {}) => {
    const res = await fetch(`${base}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(uid ? { Authorization: `Bearer ${uid}` } : {}) }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  return { db, tokens, call, setNow: (ms) => { nowMs = ms; }, getNow: () => nowMs, close: () => new Promise((r) => server.close(r)) };
}

test('non-admins and suspended admins are refused', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('status', 'owner9')).status, 403);
    assert.equal((await t.call('status', 'gone1')).status, 403);
    assert.equal((await t.call('enroll', 'owner9')).status, 403);
    assert.equal((await t.call('verify', 'owner9', { code: '123456' })).status, 403);
    assert.equal((await t.call('status')).status, 401);
  } finally { await t.close(); }
});

test('enrol, verify, and receive a token with the 2FA claims', async () => {
  const t = await setup();
  try {
    assert.equal((await t.call('status', 'admin1')).body.enrolled, false);
    assert.equal((await t.call('verify', 'admin1', { code: '000000' })).status, 400); // nothing set up yet
    const { secret } = (await t.call('enroll', 'admin1')).body;
    assert.match(secret, /^[A-Z2-7]{32}$/);

    const code = totp.codeAt(secret, totp.currentStep(t.getNow()));
    const ok = await t.call('verify', 'admin1', { code });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.customToken, 'custom:admin1');
    assert.deepEqual(t.tokens[0].claims, { adminMfa: true, adminMfaAt: Math.floor(t.getNow() / 1000) });
    assert.equal((await t.call('status', 'admin1')).body.enrolled, true);

    // Same code again: refused (replay).
    assert.equal((await t.call('verify', 'admin1', { code })).status, 401);
    // Re-enrolling a confirmed account is refused (needs a Super Admin reset).
    assert.equal((await t.call('enroll', 'admin1')).status, 409);
  } finally { await t.close(); }
});

test('five wrong codes lock 2FA for 15 minutes', async () => {
  const t = await setup();
  try {
    const { secret } = (await t.call('enroll', 'admin1')).body;
    const right = totp.codeAt(secret, totp.currentStep(t.getNow()));
    const wrong = right === '111111' ? '222222' : '111111';
    for (let i = 0; i < 5; i++) assert.equal((await t.call('verify', 'admin1', { code: wrong })).status, i < 4 ? 401 : 401);
    assert.equal((await t.call('verify', 'admin1', { code: right })).status, 429);
    t.setNow(t.getNow() + 16 * 60 * 1000);
    const later = totp.codeAt(secret, totp.currentStep(t.getNow()));
    assert.equal((await t.call('verify', 'admin1', { code: later })).status, 200);
  } finally { await t.close(); }
});
