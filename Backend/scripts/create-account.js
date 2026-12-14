#!/usr/bin/env node
/**
 * Create a Bill AI account for a company that asked for one, filled with
 * sample data so they can explore straight away.
 *
 *   npm run create-account -- --email owner@company.in --company "Company Pvt Ltd" \
 *       [--owner "Name"] [--phone 98xxxxxxxx] [--gstin 33ABCDE1234F1Z5] \
 *       [--address "..."] [--city Coimbatore] [--state "Tamil Nadu"] [--pincode 641001] \
 *       [--no-sample-data]
 *
 * Prints a temporary password once; send it to the customer and ask them to
 * change it after signing in.
 *
 * Other jobs:
 *   npm run create-account -- --clear-sample --email owner@company.in   remove the sample data
 *   npm run create-account -- --add-sample --email owner@company.in     (re)add sample data
 *   npm run create-account -- --reset-demo                                rebuild the public demo now
 */
require('dotenv').config({ quiet: true });
const admin = require('firebase-admin');
const { initFirebaseAdmin } = require('../firebaseAdmin');
const { createBusinessAccount, ensureDemoAccount, DEMO_EMAIL } = require('../demo/accounts');
const { seedSampleData, clearSampleData } = require('../demo/demoData');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

async function uidFor(email) {
  if (!email || email === true) throw new Error('Pass --email');
  return (await admin.auth().getUserByEmail(String(email).toLowerCase())).uid;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  initFirebaseAdmin();
  const db = admin.firestore();

  if (args['reset-demo']) {
    await ensureDemoAccount(admin, { force: true });
    console.log(`Demo account ${DEMO_EMAIL} rebuilt with fresh sample data.`);
    return;
  }
  if (args['clear-sample']) {
    const n = await clearSampleData(db, await uidFor(args.email));
    console.log(`Removed ${n} sample records for ${args.email}.`);
    return;
  }
  if (args['add-sample']) {
    const uid = await uidFor(args.email);
    const profile = (await db.collection('users').doc(uid).get()).data() || {};
    console.log('Added sample data:', await seedSampleData(db, uid, profile));
    return;
  }

  if (!args.email || !args.company) {
    console.error('Usage: npm run create-account -- --email owner@company.in --company "Company Name" [--owner ..] [--phone ..] [--gstin ..] [--city ..] [--state ..] [--no-sample-data]');
    process.exitCode = 1;
    return;
  }
  const str = (v) => (typeof v === 'string' ? v : '');
  const res = await createBusinessAccount({
    admin,
    email: args.email,
    companyName: str(args.company),
    ownerName: str(args.owner),
    phone: str(args.phone),
    gstin: str(args.gstin),
    address: str(args.address),
    city: str(args.city),
    state: str(args.state),
    pincode: str(args.pincode),
    sampleData: !args['no-sample-data'],
  });
  console.log('\nAccount created');
  console.log(`  Email:              ${res.email}`);
  console.log(`  Temporary password: ${res.password}`);
  if (res.seeded) console.log(`  Sample data:        ${Object.entries(res.seeded).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  console.log('\nSend these to the customer and ask them to change the password after signing in.');
  console.log(`Remove the sample data later with: npm run create-account -- --clear-sample --email ${res.email}`);
}

main()
  .then(() => process.exit(process.exitCode || 0))
  .catch((err) => {
    console.error('Failed:', err.message);
    process.exit(1);
  });
