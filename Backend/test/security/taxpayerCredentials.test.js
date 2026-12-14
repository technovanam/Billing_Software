// Per-business GST credentials: encrypted at rest, tied to the business's own
// profile GSTIN, and never returned by status().
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const secretBox = require('../../lib/secretBox');
const { createTaxpayerCredentials, CredentialsError } = require('../../gst/taxpayerCredentials');
const { createFakeFirestore } = require('../helpers/fakeFirestore');

const KEY = crypto.randomBytes(32).toString('hex');

function withKey(fn) {
  return async () => {
    const before = process.env.CREDENTIALS_ENCRYPTION_KEY;
    process.env.CREDENTIALS_ENCRYPTION_KEY = KEY;
    try { await fn(); } finally {
      if (before === undefined) delete process.env.CREDENTIALS_ENCRYPTION_KEY; else process.env.CREDENTIALS_ENCRYPTION_KEY = before;
    }
  };
}

test('secretBox round-trips and detects tampering', withKey(() => {
  const sealed = secretBox.seal('p@ss word');
  assert.notEqual(sealed.includes('p@ss'), true);
  assert.equal(secretBox.open(sealed), 'p@ss word');
  const parts = sealed.split(':');
  parts[3] = Buffer.from('tampered').toString('base64');
  assert.throws(() => secretBox.open(parts.join(':')));
  assert.throws(() => secretBox.open(sealed, { CREDENTIALS_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex') }));
}));

test('without a key nothing is stored', async () => {
  const before = process.env.CREDENTIALS_ENCRYPTION_KEY;
  delete process.env.CREDENTIALS_ENCRYPTION_KEY;
  try {
    const db = createFakeFirestore();
    db.store.set('users/u1', { gstin: '33AMWPB2116Q1ZS' });
    const creds = createTaxpayerCredentials({ db: () => db });
    await assert.rejects(creds.saveEinvoice('u1', { username: 'apiuser', password: 'secret1' }), (e) => e instanceof CredentialsError && e.status === 501);
    assert.equal(db.store.has('users/u1/gspCredentials/einvoice'), false);
  } finally {
    if (before !== undefined) process.env.CREDENTIALS_ENCRYPTION_KEY = before;
  }
});

test('credentials use the profile GSTIN, are encrypted, and are never echoed', withKey(async () => {
  const db = createFakeFirestore();
  db.store.set('users/u1', { gstin: '33amwpb2116q1zs' });
  db.store.set('users/u2', { gstin: '' });
  const creds = createTaxpayerCredentials({ db: () => db });

  await assert.rejects(creds.saveEinvoice('u2', { username: 'apiuser', password: 'secret1' }), /GSTIN/);
  await creds.saveEinvoice('u1', { username: 'apiuser', password: 'secret1', gstin: '29ABCDE1234F1Z5' });
  const stored = db.store.get('users/u1/gspCredentials/einvoice');
  assert.equal(stored.password, undefined);
  assert.equal(JSON.stringify(stored).includes('secret1'), false);

  const status = await creds.status('u1');
  assert.equal(status.gstin, '33AMWPB2116Q1ZS');
  assert.deepEqual(Object.keys(status.einvoice).sort(), ['savedAt', 'username']);
  assert.equal(JSON.stringify(status).includes('secret1'), false);

  // The GSTIN passed in the request is ignored; the profile GSTIN is used.
  assert.deepEqual(await creds.einvoiceTaxpayer('u1'), { gstin: '33AMWPB2116Q1ZS', username: 'apiuser', password: 'secret1' });
  assert.equal(await creds.einvoiceTaxpayer('u2'), null);

  await creds.saveGstr('u1', { username: 'gstuser' });
  assert.deepEqual(await creds.gstrTaxpayer('u1'), { gstin: '33AMWPB2116Q1ZS', username: 'gstuser' });
  await creds.remove('u1', 'einvoice');
  assert.equal(await creds.einvoiceTaxpayer('u1'), null);
}));

test('backups never include secrets', () => {
  const { BACKUP_EXCLUDED_COLLECTIONS } = require('../../superAdmin/router');
  for (const c of ['adminSecrets', 'gspCredentials', 'cashierSecrets']) assert.ok(BACKUP_EXCLUDED_COLLECTIONS.has(c), c);
});
