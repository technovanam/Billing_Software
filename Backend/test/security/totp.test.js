// Admin 2FA: RFC 6238 codes, replay protection, and the claim freshness check
// that requirePlatformAdmin and firestore.rules rely on.
const test = require('node:test');
const assert = require('node:assert/strict');
const totp = require('../../auth/totp');
const { hasFreshAdminMfa, MFA_SESSION_MS } = require('../../superAdmin/mfa');

// RFC 6238 appendix B, SHA-1 secret "12345678901234567890" (last 6 digits).
const RFC_SECRET = totp.base32Encode(Buffer.from('12345678901234567890'));

test('codes match the RFC 6238 test vectors', () => {
  const vectors = [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [2000000000, '279037']];
  for (const [seconds, code] of vectors) {
    assert.equal(totp.codeAt(RFC_SECRET, Math.floor(seconds / 30)), code, `t=${seconds}`);
  }
});

test('verifyCode accepts the current code and one step of drift, nothing else', () => {
  const secret = totp.generateSecret();
  const nowMs = 1_800_000_000_000;
  const step = totp.currentStep(nowMs);
  assert.equal(totp.verifyCode(secret, totp.codeAt(secret, step), { nowMs }), step);
  assert.equal(totp.verifyCode(secret, totp.codeAt(secret, step - 1), { nowMs }), step - 1);
  assert.equal(totp.verifyCode(secret, totp.codeAt(secret, step - 3), { nowMs }), null);
  assert.equal(totp.verifyCode(secret, '123456' === totp.codeAt(secret, step) ? '654321' : '123456', { nowMs }), null);
  assert.equal(totp.verifyCode(secret, 'abcdef', { nowMs }), null);
  assert.equal(totp.verifyCode(secret, '', { nowMs }), null);
});

test('a used code cannot be used again', () => {
  const secret = totp.generateSecret();
  const nowMs = 1_800_000_000_000;
  const step = totp.currentStep(nowMs);
  const code = totp.codeAt(secret, step);
  assert.equal(totp.verifyCode(secret, code, { nowMs, afterStep: step }), null);
});

test('base32 round-trips', () => {
  const buf = Buffer.from('any secret bytes!');
  assert.deepEqual(totp.base32Decode(totp.base32Encode(buf)), buf);
});

test('admin sessions need a recent 2FA claim', () => {
  const now = Date.now();
  const at = Math.floor(now / 1000);
  assert.equal(hasFreshAdminMfa({ adminMfa: true, adminMfaAt: at }, now), true);
  assert.equal(hasFreshAdminMfa({ adminMfa: true, adminMfaAt: at }, now + MFA_SESSION_MS + 1000), false);
  assert.equal(hasFreshAdminMfa({ adminMfaAt: at }, now), false);
  assert.equal(hasFreshAdminMfa({ adminMfa: 'true', adminMfaAt: at }, now), false);
  assert.equal(hasFreshAdminMfa({}, now), false);
  assert.equal(hasFreshAdminMfa(null, now), false);
});
