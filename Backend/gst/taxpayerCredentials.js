// Each business's own GST credentials, kept where no browser can read them:
// users/{uid}/gspCredentials/{einvoice|gstr} (firestore.rules deny all client
// access). The e-invoice API password is encrypted (lib/secretBox.js).
// The GSTIN always comes from the business profile, never from the request.
const secretBox = require('../lib/secretBox');

const GSTIN_RE = /^\d{2}[A-Z0-9]{13}$/;
const USERNAME_RE = /^[A-Za-z0-9._@-]{3,60}$/;

class CredentialsError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function createTaxpayerCredentials({ db, now = () => new Date().toISOString() }) {
  const ref = (uid, kind) => db().collection('users').doc(uid).collection('gspCredentials').doc(kind);

  async function profileGstin(uid) {
    const snap = await db().collection('users').doc(uid).get();
    const gstin = String((snap.exists && snap.data().gstin) || '').trim().toUpperCase();
    return GSTIN_RE.test(gstin) ? gstin : '';
  }

  async function status(uid) {
    const [gstin, einv, gstr] = await Promise.all([profileGstin(uid), ref(uid, 'einvoice').get(), ref(uid, 'gstr').get()]);
    return {
      gstin,
      einvoice: einv.exists ? { username: einv.data().username, savedAt: einv.data().savedAt || null } : null,
      gstr: gstr.exists ? { username: gstr.data().username, savedAt: gstr.data().savedAt || null } : null,
      canStoreSecrets: secretBox.isConfigured(),
    };
  }

  async function saveEinvoice(uid, { username, password }) {
    if (!USERNAME_RE.test(String(username || ''))) throw new CredentialsError('Enter your e-invoice API username.');
    if (typeof password !== 'string' || password.length < 4 || password.length > 128) throw new CredentialsError('Enter your e-invoice API password.');
    if (!secretBox.isConfigured()) throw new CredentialsError('The server cannot store passwords yet (CREDENTIALS_ENCRYPTION_KEY is not set).', 501);
    if (!(await profileGstin(uid))) throw new CredentialsError('Add a valid GSTIN to your business profile first.');
    await ref(uid, 'einvoice').set({ username, passwordEnc: secretBox.seal(password), savedAt: now() });
  }

  async function saveGstr(uid, { username }) {
    if (!USERNAME_RE.test(String(username || ''))) throw new CredentialsError('Enter your GST portal username.');
    if (!(await profileGstin(uid))) throw new CredentialsError('Add a valid GSTIN to your business profile first.');
    await ref(uid, 'gstr').set({ username, savedAt: now() });
  }

  const remove = (uid, kind) => ref(uid, kind).delete();

  // -> { gstin, username, password } or null
  async function einvoiceTaxpayer(uid) {
    const [gstin, snap] = await Promise.all([profileGstin(uid), ref(uid, 'einvoice').get()]);
    if (!gstin || !snap.exists) return null;
    return { gstin, username: snap.data().username, password: secretBox.open(snap.data().passwordEnc) };
  }

  async function gstrTaxpayer(uid) {
    const [gstin, snap] = await Promise.all([profileGstin(uid), ref(uid, 'gstr').get()]);
    if (!gstin || !snap.exists) return null;
    return { gstin, username: snap.data().username };
  }

  return { status, saveEinvoice, saveGstr, remove, einvoiceTaxpayer, gstrTaxpayer };
}

module.exports = { createTaxpayerCredentials, CredentialsError };
