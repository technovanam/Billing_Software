// Business accounts are created by us, not by public sign-up: a company asks
// through the website, and we create their login with createBusinessAccount()
// (see scripts/create-account.js). The public demo is one shared account that
// visitors enter with a one-off sign-in token, never a password.
//
// Accounts made here have no billingModel, so the free-trial / autopay gate
// does not apply to them (firestore.rules hasAccess(), utils/subscriptionAccess.js).
const crypto = require('crypto');
const { seedSampleData, wipeAccountData, gstin } = require('./demoData');

const DEMO_EMAIL = process.env.DEMO_ACCOUNT_EMAIL || 'demo@billai.demo';
// The demo goes back to a clean sample set once it is this old
const DEMO_RESET_MS = Number(process.env.DEMO_RESET_HOURS || 6) * 60 * 60 * 1000;

const DEMO_PROFILE = {
  companyName: 'Aruvi Traders (Demo)',
  ownerName: 'Demo Owner',
  phone: '9000000000',
  gstin: gstin('33AAJFA1234B1Z'),
  address: '27, Oppanakara Street',
  city: 'Coimbatore',
  state: 'Tamil Nadu',
  pincode: '641001',
  logoURL: '',
  bank: { bankName: 'State Bank of India', accountName: 'Aruvi Traders', accountNumber: '00000012345678', ifsc: 'SBIN0000001', branch: 'Town Hall, Coimbatore', upiId: 'aruvitraders@upi' },
};

const tempPassword = () => `${crypto.randomBytes(6).toString('base64url')}-${crypto.randomInt(1000, 9999)}`;

async function findUser(auth, email) {
  try {
    return await auth.getUserByEmail(email);
  } catch (err) {
    if (err.code === 'auth/user-not-found') return null;
    throw err;
  }
}

/**
 * Creates a login and company profile for a business, optionally filled with
 * sample data. Returns { uid, email, password } — the temporary password is
 * only ever returned here, so pass it on to the customer straight away.
 */
async function createBusinessAccount({ admin, email, companyName, ownerName = '', phone = '', gstin: gst = '', address = '', city = '', state = '', pincode = '', sampleData = true }) {
  const auth = admin.auth();
  const db = admin.firestore();
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A valid email is required');
  if (!companyName) throw new Error('A company name is required');
  if (await findUser(auth, email)) throw new Error(`An account for ${email} already exists`);

  const password = tempPassword();
  const user = await auth.createUser({ email, password, displayName: ownerName || companyName, emailVerified: true });
  const profile = { companyName, ownerName, email, phone, gstin: gst.toUpperCase(), address, city, state, pincode, logoURL: '', status: 'Active', accountType: 'managed', createdAt: new Date() };
  await db.collection('users').doc(user.uid).set(profile);
  const seeded = sampleData ? await seedSampleData(db, user.uid, profile) : null;
  return { uid: user.uid, email, password, seeded };
}

/** The demo account's uid, creating the account and its data if needed. */
async function ensureDemoAccount(admin, { force = false } = {}) {
  const auth = admin.auth();
  const db = admin.firestore();
  let user = await findUser(auth, DEMO_EMAIL);
  // Random password nobody knows: the demo is only entered with a custom token
  if (!user) user = await auth.createUser({ email: DEMO_EMAIL, password: crypto.randomBytes(24).toString('hex'), displayName: DEMO_PROFILE.ownerName, emailVerified: true });

  const ref = db.collection('users').doc(user.uid);
  const snap = await ref.get();
  const resetAt = snap.exists ? snap.get('demoResetAt') : null;
  const age = resetAt ? Date.now() - resetAt.toMillis() : Infinity;
  if (force || age > DEMO_RESET_MS) {
    await wipeAccountData(db, user.uid);
    const profile = { ...DEMO_PROFILE, email: DEMO_EMAIL, status: 'Active', accountType: 'demo', isDemo: true, createdAt: snap.exists && snap.get('createdAt') ? snap.get('createdAt') : new Date(), demoResetAt: new Date() };
    await ref.set(profile);
    await seedSampleData(db, user.uid, profile);
  }
  return user.uid;
}

// One demo check at a time, so two visitors arriving together do not both reset it
let pending = null;
function ensureDemoOnce(admin) {
  if (!pending) pending = ensureDemoAccount(admin).finally(() => (pending = null));
  return pending;
}

/** A one-time sign-in token for the demo account. */
async function demoSignInToken(admin) {
  const tag = (stage) => (err) => {
    err.demoStage = stage;
    throw err;
  };
  const uid = await ensureDemoOnce(admin).catch(tag('account'));
  return admin.auth().createCustomToken(uid, { demo: true }).catch(tag('token'));
}

module.exports = { createBusinessAccount, ensureDemoAccount, demoSignInToken, DEMO_EMAIL };
