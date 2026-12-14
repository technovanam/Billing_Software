// firestore.rules in the Firestore emulator. Run: npm test (in rules-tests/).
const test = require('node:test');
const { before, after, beforeEach } = require('node:test');
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const {
  doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, collectionGroup, getDocs, writeBatch, serverTimestamp, query,
} = require('firebase/firestore');

let env;
const OWNER = 'owner1';
const OTHER = 'owner2';
const nowSec = () => Math.floor(Date.now() / 1000);
const mfa = () => ({ adminMfa: true, adminMfaAt: nowSec() });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules-test',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
});
after(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', OWNER), { companyName: 'Acme', gstin: '33AMWPB2116Q1ZS', status: 'Active' });
    await setDoc(doc(db, 'users', OTHER), { companyName: 'Other Co', status: 'Active' });
    await setDoc(doc(db, 'users', OWNER, 'customers', 'c1'), { name: 'Ravi' });
    await setDoc(doc(db, 'users', OWNER, 'invoices', 'inv1'), { invoiceNumber: '001/2026-27', amount: 100 });
    await setDoc(doc(db, 'users', OWNER, 'invoiceNumbers', '001_2026-27'), { invoiceId: 'inv1', invoiceNumber: '001/2026-27' });
    await setDoc(doc(db, 'users', OWNER, 'gspCredentials', 'einvoice'), { username: 'u', passwordEnc: 'x' });
    await setDoc(doc(db, 'users', OWNER, 'team', 'acc@example.com'), { email: 'acc@example.com', role: 'accountant', ownerUid: OWNER });
    await setDoc(doc(db, 'users', OWNER, 'team', 'view@example.com'), { email: 'view@example.com', role: 'viewer', ownerUid: OWNER });
    await setDoc(doc(db, 'adminUsers', 'super1'), { role: 'Super Admin', status: 'Active', email: 'super@example.com' });
    await setDoc(doc(db, 'adminUsers', 'support1'), { role: 'Support Admin', status: 'Active' });
    await setDoc(doc(db, 'adminRoles', 'Support Admin'), { permissions: { 'View Businesses': true } });
    await setDoc(doc(db, 'adminSecrets', 'super1'), { secret: 'S' });
  });
});

const owner = () => env.authenticatedContext(OWNER, { email: 'owner@example.com', email_verified: true }).firestore();

test('owner edits profile fields but not plan, status or feature switches', async () => {
  const db = owner();
  await assertSucceeds(updateDoc(doc(db, 'users', OWNER), { companyName: 'Acme Traders', bank: { ifsc: 'X' } }));
  for (const field of ['status', 'planName', 'subscriptionExpiry', 'customFeatures', 'anyNewField']) {
    await assertFails(updateDoc(doc(db, 'users', OWNER), { [field]: 'x' }));
  }
  await assertFails(getDoc(doc(db, 'users', OTHER)));
});

test('invoice numbers: must be claimed, unique, and invoices cannot be deleted', async () => {
  const db = owner();
  // No claim: refused.
  await assertFails(setDoc(doc(db, 'users', OWNER, 'invoices', 'inv2'), { invoiceNumber: '002/2026-27' }));
  // Claim + invoice in one batch: allowed.
  const ok = writeBatch(db);
  ok.set(doc(db, 'users', OWNER, 'invoiceNumbers', '002_2026-27'), { invoiceId: 'inv2', invoiceNumber: '002/2026-27', createdAt: serverTimestamp() });
  ok.set(doc(db, 'users', OWNER, 'invoices', 'inv2'), { invoiceNumber: '002/2026-27' });
  await assertSucceeds(ok.commit());
  // Same number again: the claim exists, so it cannot be created or reused.
  const dup = writeBatch(db);
  dup.set(doc(db, 'users', OWNER, 'invoiceNumbers', '002_2026-27'), { invoiceId: 'inv3', invoiceNumber: '002/2026-27', createdAt: serverTimestamp() });
  dup.set(doc(db, 'users', OWNER, 'invoices', 'inv3'), { invoiceNumber: '002/2026-27' });
  await assertFails(dup.commit());
  await assertFails(setDoc(doc(db, 'users', OWNER, 'invoices', 'inv3'), { invoiceNumber: '002/2026-27' }));
  // Changing a number needs a new claim; other edits do not.
  await assertSucceeds(updateDoc(doc(db, 'users', OWNER, 'invoices', 'inv1'), { status: 'Paid' }));
  await assertFails(updateDoc(doc(db, 'users', OWNER, 'invoices', 'inv1'), { invoiceNumber: '002/2026-27' }));
  // Claims and invoices are permanent.
  await assertFails(deleteDoc(doc(db, 'users', OWNER, 'invoiceNumbers', '001_2026-27')));
  await assertFails(deleteDoc(doc(db, 'users', OWNER, 'invoices', 'inv1')));
});

test('suspended business: read-only', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'users', OWNER), { status: 'Suspended' }));
  const db = owner();
  await assertSucceeds(getDoc(doc(db, 'users', OWNER, 'customers', 'c1')));
  await assertFails(setDoc(doc(db, 'users', OWNER, 'customers', 'c2'), { name: 'New' }));
  await assertFails(updateDoc(doc(db, 'users', OWNER, 'invoices', 'inv1'), { status: 'Paid' }));
  await assertFails(setDoc(doc(db, 'users', OWNER, 'settings', 'x'), { a: 1 }));
});

test('team: accountant writes, viewer reads only, unverified email gets nothing', async () => {
  const acc = env.authenticatedContext('accUid', { email: 'acc@example.com', email_verified: true }).firestore();
  const viewer = env.authenticatedContext('viewUid', { email: 'view@example.com', email_verified: true }).firestore();
  const unverified = env.authenticatedContext('x', { email: 'acc@example.com', email_verified: false }).firestore();
  await assertSucceeds(setDoc(doc(acc, 'users', OWNER, 'customers', 'c3'), { name: 'A' }));
  await assertSucceeds(getDoc(doc(viewer, 'users', OWNER, 'customers', 'c1')));
  await assertFails(setDoc(doc(viewer, 'users', OWNER, 'customers', 'c4'), { name: 'B' }));
  await assertFails(getDoc(doc(unverified, 'users', OWNER, 'customers', 'c1')));
});

test('secrets are unreadable by everyone in the browser', async () => {
  const superAdmin = env.authenticatedContext('super1', mfa()).firestore();
  await assertFails(getDoc(doc(owner(), 'users', OWNER, 'gspCredentials', 'einvoice')));
  await assertFails(setDoc(doc(owner(), 'users', OWNER, 'gspCredentials', 'einvoice'), { username: 'x' }));
  await assertFails(getDoc(doc(superAdmin, 'users', OWNER, 'gspCredentials', 'einvoice')));
  await assertFails(getDoc(doc(superAdmin, 'adminSecrets', 'super1')));
});

test('admins need a fresh 2FA session', async () => {
  const noMfa = env.authenticatedContext('super1', {}).firestore();
  const stale = env.authenticatedContext('super1', { adminMfa: true, adminMfaAt: nowSec() - 13 * 3600 }).firestore();
  const fresh = env.authenticatedContext('super1', mfa()).firestore();
  await assertFails(getDoc(doc(noMfa, 'users', OWNER)));
  await assertFails(getDoc(doc(noMfa, 'adminUsers', 'super1')));
  await assertFails(getDoc(doc(stale, 'users', OWNER)));
  await assertSucceeds(getDoc(doc(fresh, 'users', OWNER)));
  await assertSucceeds(getDocs(query(collectionGroup(fresh, 'customers'))));
});

test('admin roles: business data needs its permission', async () => {
  const support = env.authenticatedContext('support1', mfa()).firestore();
  await assertSucceeds(getDoc(doc(support, 'users', OWNER))); // View Businesses
  await assertFails(getDoc(doc(support, 'users', OWNER, 'customers', 'c1')));
  await assertFails(getDoc(doc(support, 'users', OWNER, 'invoices', 'inv1')));
  await assertFails(getDocs(query(collectionGroup(support, 'invoices'))));
  await assertFails(updateDoc(doc(support, 'users', OWNER), { status: 'Suspended' }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'adminRoles', 'Support Admin'), { permissions: { 'View Businesses': true, 'View Payments': true, 'Suspend Business': true } }));
  await assertSucceeds(getDocs(query(collectionGroup(support, 'invoices'))));
  await assertFails(getDoc(doc(support, 'users', OWNER, 'customers', 'c1')));
  await assertSucceeds(updateDoc(doc(support, 'users', OWNER), { status: 'Suspended' }));
  await assertFails(updateDoc(doc(support, 'users', OWNER), { planName: 'Pro' })); // Suspend only changes status
});

test('admin log entries must name the signed-in admin', async () => {
  const sa = env.authenticatedContext('super1', mfa()).firestore();
  await assertSucceeds(addDoc(collection(sa, 'auditLogs'), { adminUid: 'super1', action: 'X', timestamp: serverTimestamp() }));
  await assertFails(addDoc(collection(sa, 'auditLogs'), { adminUid: 'support1', action: 'X', timestamp: serverTimestamp() }));
  await assertFails(addDoc(collection(sa, 'auditLogs'), { adminUid: 'super1', action: 'X', timestamp: new Date(2020, 0, 1) }));
  await assertFails(addDoc(collection(owner(), 'auditLogs'), { adminUid: OWNER, action: 'X', timestamp: serverTimestamp() }));
});

test('the app\'s create-invoice transaction works, and loses cleanly on a clash', async () => {
  const { runTransaction } = require('firebase/firestore');
  const db = owner();
  const create = (id, number) => runTransaction(db, async (tx) => {
    const claimRef = doc(db, 'users', OWNER, 'invoiceNumbers', number.replace(/\//g, '_'));
    if ((await tx.get(claimRef)).exists()) throw new Error('duplicate');
    tx.set(claimRef, { invoiceId: id, invoiceNumber: number, createdAt: serverTimestamp() });
    tx.set(doc(db, 'users', OWNER, 'invoices', id), { invoiceNumber: number, amount: 10 });
  });
  await assertSucceeds(create('inv9', '009/2026-27'));
  // The app sees the existing claim and stops ...
  await require('node:assert/strict').rejects(create('inv10', '009/2026-27'), /duplicate/);
  // ... and a client that skips the check is refused by the rules.
  const sneaky = writeBatch(db);
  sneaky.set(doc(db, 'users', OWNER, 'invoiceNumbers', '009_2026-27'), { invoiceId: 'inv10', invoiceNumber: '009/2026-27', createdAt: serverTimestamp() });
  sneaky.set(doc(db, 'users', OWNER, 'invoices', 'inv10'), { invoiceNumber: '009/2026-27' });
  await assertFails(sneaky.commit());
  // Accountant (team member) can bill too.
  const acc = env.authenticatedContext('accUid', { email: 'acc@example.com', email_verified: true }).firestore();
  await assertSucceeds(runTransaction(acc, async (tx) => {
    const claimRef = doc(acc, 'users', OWNER, 'invoiceNumbers', '010_2026-27');
    await tx.get(claimRef);
    tx.set(claimRef, { invoiceId: 'inv11', invoiceNumber: '010/2026-27', createdAt: serverTimestamp() });
    tx.set(doc(acc, 'users', OWNER, 'invoices', 'inv11'), { invoiceNumber: '010/2026-27' });
  }));
});
