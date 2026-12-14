// Sample books for a business account: customers, products, invoices across
// the last few months (paid, part-paid, unpaid and overdue), the payments
// against them, and expenses. Used for the public demo account and for
// accounts we create for companies on request.
//
// Every seeded document carries `sample: true`, so clearSampleData() can take
// it all out again without touching anything the business added itself.
// Invoice tax fields come from lib/gst.js (the server copy of the app's GST
// engine), so seeded bills look exactly like ones made in the app.
const crypto = require('crypto');
const gst = require('../lib/gst');

const SAMPLE_COLLECTIONS = ['customers', 'products', 'invoices', 'payments', 'expenses'];
// Each invoice number is claimed in users/{uid}/invoiceNumbers (see
// Frontend/src/utils/invoiceNumbers.js and firestore.rules); sample claims go
// with the sample invoices.
const CLAIMS = 'invoiceNumbers';
const numberKey = (n) => String(n).replace(/\//g, '_');
const DECLARATION = 'We declare that this invoice shows the actual price of the goods Described and that all Particulars are true and correct.';

// GSTIN check digit (same algorithm as Frontend/src/chatbot/gstin.js)
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function gstin(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = CHARS.indexOf(first14[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return first14 + CHARS[(36 - (sum % 36)) % 36];
}

const CUSTOMERS = [
  { name: 'Sri Murugan Traders', gstin: gstin('33AAKFS4821M1Z'), phone: '9843012345', email: 'accounts@srimurugan.example', address: '14, Big Bazaar Street', city: 'Coimbatore', state: 'Tamil Nadu', pincode: '641001' },
  { name: 'Nila Engineering Works', gstin: gstin('33AADFN7310K1Z'), phone: '9876543210', email: 'purchase@nilaeng.example', address: 'SIDCO Industrial Estate, Plot 22', city: 'Coimbatore', state: 'Tamil Nadu', pincode: '641021' },
  { name: 'Greenleaf Café', gstin: gstin('33ABHPG2244C1Z'), phone: '9790011223', email: 'hello@greenleaf.example', address: '8, Race Course Road', city: 'Coimbatore', state: 'Tamil Nadu', pincode: '641018' },
  { name: 'Arka Studio LLP', gstin: gstin('29AAQFA9182R1Z'), phone: '9845098450', email: 'billing@arkastudio.example', address: '3rd Floor, 100 Feet Road, Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
  { name: 'Bluefin Media', gstin: gstin('33AAMFB5531Q1Z'), phone: '9940022334', email: 'finance@bluefin.example', address: '21, Cathedral Road', city: 'Chennai', state: 'Tamil Nadu', pincode: '600086' },
  { name: 'Kaveri Textiles', gstin: gstin('33AAHCK6620D1Z'), phone: '9443322110', email: 'kaveri.tex@example.com', address: '55, Kamaraj Road', city: 'Tiruppur', state: 'Tamil Nadu', pincode: '641604' },
  { name: 'Ravi Kumar', gstin: '', phone: '9566778899', email: 'ravi.k@example.com', address: '12, Gandhi Nagar', city: 'Erode', state: 'Tamil Nadu', pincode: '638009' },
  { name: 'Coastal Foods Pvt Ltd', gstin: gstin('32AAECC3412F1Z'), phone: '9847012121', email: 'ap@coastalfoods.example', address: 'MG Road, Ernakulam', city: 'Kochi', state: 'Kerala', pincode: '682016' },
];

// [name, hsn, unit, price, gstRate, purchasePrice, category, sku]
const PRODUCTS = [
  ['Basmati Rice 25 kg', '1006', 'Bag', 2450, 5, 2100, 'Groceries', 'GR-RICE25'],
  ['Sunflower Oil 15 L', '1512', 'Tin', 2150, 5, 1880, 'Groceries', 'GR-OIL15'],
  ['A4 Copier Paper (500 sheets)', '4802', 'Ream', 265, 12, 210, 'Stationery', 'ST-A4'],
  ['Office Chair, Ergonomic', '9401', 'Nos', 6800, 18, 5200, 'Furniture', 'FU-CHAIR'],
  ['LED Panel Light 18W', '9405', 'Nos', 540, 18, 380, 'Electricals', 'EL-LED18'],
  ['MS Bracket (HSN 7326)', '7326', 'Nos', 42, 18, 30, 'Hardware', 'HW-MSBR'],
  ['Cotton Fabric, per metre', '5208', 'Mtr', 180, 5, 140, 'Textiles', 'TX-COT'],
  ['Laptop Bag', '4202', 'Nos', 1250, 18, 900, 'Accessories', 'AC-BAG'],
  ['Website Design', '998314', 'Job', 35000, 18, 0, 'Services', 'SV-WEB'],
  ['Annual Maintenance Contract', '998713', 'Year', 18000, 18, 0, 'Services', 'SV-AMC'],
  ['Social Media Management (monthly)', '998361', 'Month', 15000, 18, 0, 'Services', 'SV-SMM'],
  ['Installation Charges', '998719', 'Job', 2500, 18, 0, 'Services', 'SV-INST'],
];

// Invoices: [customer index, days ago, [[product index, qty], ...], status, part-paid share]
const INVOICES = [
  [0, 150, [[0, 10], [1, 6]], 'Paid'],
  [1, 142, [[5, 500], [11, 1]], 'Paid'],
  [3, 135, [[8, 1]], 'Paid'],
  [2, 128, [[3, 4], [4, 12]], 'Paid'],
  [4, 120, [[10, 1]], 'Paid'],
  [5, 112, [[6, 400]], 'Paid'],
  [0, 104, [[0, 12], [2, 20]], 'Paid'],
  [7, 96, [[0, 20], [1, 10]], 'Paid'],
  [1, 88, [[5, 800], [4, 20]], 'Paid'],
  [4, 82, [[10, 1]], 'Paid'],
  [6, 75, [[7, 2], [2, 5]], 'Paid'],
  [2, 68, [[9, 1]], 'Partial', 0.5],
  [3, 61, [[10, 1], [11, 1]], 'Paid'],
  [5, 54, [[6, 650]], 'Partial', 0.6],
  [0, 47, [[0, 8], [1, 8]], 'Paid'],
  [1, 41, [[5, 1200]], 'Unpaid'],
  [4, 35, [[10, 1]], 'Paid'],
  [7, 29, [[0, 15], [1, 12]], 'Partial', 0.4],
  [3, 22, [[8, 1], [11, 1]], 'Unpaid'],
  [2, 16, [[3, 2], [4, 6]], 'Paid'],
  [6, 11, [[7, 1]], 'Unpaid'],
  [0, 7, [[0, 6], [2, 10]], 'Unpaid'],
  [4, 4, [[10, 1]], 'Unpaid'],
  [1, 1, [[5, 600], [11, 1]], 'Unpaid'],
];

// [title, category, amount, days ago]
const EXPENSES = [
  ['Shop rent', 'Rent Expense', 25000, 140],
  ['Electricity bill', 'Utilities', 4820, 132],
  ['Shop rent', 'Rent Expense', 25000, 110],
  ['Broadband', 'IT and Internet Expenses', 1179, 101],
  ['Delivery van fuel', 'Automobile Expense', 3600, 90],
  ['Shop rent', 'Rent Expense', 25000, 80],
  ['Printer cartridges', 'Office Supplies', 2350, 66],
  ['Electricity bill', 'Utilities', 5210, 58],
  ['Shop rent', 'Rent Expense', 25000, 50],
  ['Facebook ads', 'Advertising & Marketing', 6000, 38],
  ['Courier charges', 'Postage & Delivery', 840, 27],
  ['Shop rent', 'Rent Expense', 25000, 20],
  ['Accounting software', 'Software', 1499, 12],
  ['Mobile recharge', 'Telephone Expense', 599, 5],
];

const METHODS = ['UPI', 'Bank Transfer', 'UPI', 'Cash', 'Cheque', 'UPI'];

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDate = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-${String(d.getDate()).padStart(2, '0')}`;
};
// Noon local time, so the date never slips a day across time zones
const daysAgo = (n, now) => {
  const d = new Date(now.getTime() - n * DAY_MS);
  d.setHours(12, 0, 0, 0);
  return d;
};
const fyOf = (d) => {
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${String(start + 1).slice(2)}`;
};

// The tax fields the app's taxFieldsForSave() stores for an INR invoice
function taxFields(base) {
  const t = gst.computeInvoice(base);
  return {
    gstVersion: base.gstVersion,
    items: t.lines.map(({ gross, discountPct, tax, total, ...l }) => ({ ...l, discountAmount: l.discountAmount, amount: l.taxable })),
    taxableAmount: t.taxableAmount,
    discountAmount: t.discountAmount,
    cgstAmount: t.cgstAmount,
    sgstAmount: t.sgstAmount,
    igstAmount: t.igstAmount,
    cessAmount: t.cessAmount || 0,
    tcsAmount: t.tcsAmount || 0,
    totalTax: t.totalTax,
    taxCharged: t.taxCharged ?? t.totalTax,
    roundOffAmount: t.roundOffAmount,
    taxBreakup: t.taxBreakup,
    hsnSummary: t.hsnSummary,
    amount: t.total,
  };
}

/** Builds every sample document (pure; no database). */
function buildSampleData(seller, now = new Date()) {
  const ts = (d) => d; // Firestore stores JS Dates as Timestamps
  const customers = CUSTOMERS.map((c, i) => ({
    id: `sample-cust-${i + 1}`,
    data: { ...c, taxId: c.gstin, openingBalance: 0, sample: true, createdAt: ts(daysAgo(160 - i, now)), updatedAt: ts(now) },
  }));
  const products = PRODUCTS.map(([name, hsn, unit, price, gstRate, purchasePrice, category, sku], i) => ({
    id: `sample-prod-${i + 1}`,
    data: { name, hsn, unit, price, gstRate, cessRate: 0, purchasePrice, category, sku, priceHistory: [], sample: true, createdAt: ts(daysAgo(165, now)), updatedAt: ts(now) },
  }));

  const invoices = [];
  const payments = [];
  const counters = {};
  for (const [ci, ago, lines, status, share = 0] of INVOICES) {
    const cust = customers[ci];
    const client = { id: cust.id, ...cust.data };
    delete client.sample;
    const date = daysAgo(ago, now);
    const due = new Date(date.getTime() + 15 * DAY_MS);
    const fy = fyOf(date);
    counters[fy] = (counters[fy] || 0) + 1;
    const pos = gst.placeOfSupply(seller, client);
    const base = {
      items: lines.map(([pi, quantity], k) => {
        const p = products[pi].data;
        return { id: k + 1, productId: products[pi].id, description: p.name, hsnCode: p.hsn, quantity, unit: p.unit, rate: p.price, discount: 0, gstRate: p.gstRate };
      }),
      gstVersion: gst.GST_VERSION,
      isGstEnabled: true,
      isRoundOff: true,
      isInterState: pos.isInterState,
      placeOfSupply: pos.code ? { code: pos.code, name: pos.name } : null,
    };
    const tax = taxFields(base);
    const total = tax.amount;
    const paid = status === 'Paid' ? total : status === 'Partial' ? Math.round(total * share) : 0;
    const paidOn = new Date(Math.min(date.getTime() + (5 + (ago % 9)) * DAY_MS, now.getTime()));
    const method = METHODS[invoices.length % METHODS.length];
    const id = `sample-inv-${String(invoices.length + 1).padStart(2, '0')}`;

    invoices.push({
      id,
      data: {
        invoiceNumber: `${String(counters[fy]).padStart(3, '0')}/${fy}`,
        invoiceDate: isoDate(date),
        dueDate: isoDate(due),
        poNumber: '',
        poDate: '',
        dcNumber: '',
        dcDate: '',
        clientId: cust.id,
        client,
        ...base,
        ...tax,
        seller: gst.sellerSnapshot(seller),
        status,
        paidAmount: paid,
        tdsAmount: 0,
        ...(paid ? { paymentMethod: method, paymentDate: ts(paidOn) } : {}),
        declaration: DECLARATION,
        invoiceNotes: 'Thank you for your business.',
        paymentToken: crypto.randomBytes(16).toString('hex'),
        sample: true,
        createdAt: ts(date),
        updatedAt: ts(paid ? paidOn : date),
      },
    });
    if (paid) {
      payments.push({
        id: `sample-pay-${payments.length + 1}`,
        data: { invoiceId: id, amount: paid, method, transactionId: method === 'Cash' ? '' : `TXN${date.getTime().toString().slice(-8)}`, paymentDate: ts(paidOn), status: 'completed', sample: true, createdAt: ts(paidOn) },
      });
    }
  }

  const expenses = EXPENSES.map(([title, category, amount, ago], i) => ({
    id: `sample-exp-${i + 1}`,
    data: { title, category, amount, currency: 'INR', expenseDate: isoDate(daysAgo(ago, now)), invoiceNumber: '', notes: '', customerId: '', customerName: '', itemized: false, receiptName: '', sample: true, createdAt: ts(daysAgo(ago, now)) },
  }));

  return { customers, products, invoices, payments, expenses };
}

async function commitInChunks(db, ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    ops.slice(i, i + 400).forEach((op) => op(batch));
    await batch.commit();
  }
}

/** Removes every document marked `sample: true` from the account. */
async function clearSampleData(db, uid) {
  let removed = 0;
  for (const name of [...SAMPLE_COLLECTIONS, CLAIMS]) {
    const snap = await db.collection('users').doc(uid).collection(name).where('sample', '==', true).get();
    await commitInChunks(db, snap.docs.map((d) => (b) => b.delete(d.ref)));
    removed += snap.size;
  }
  return removed;
}

/** Replaces the account's sample data with a fresh set dated around today. */
async function seedSampleData(db, uid, seller, now = new Date()) {
  await clearSampleData(db, uid);
  const data = buildSampleData(seller, now);
  const user = db.collection('users').doc(uid);
  const ops = [];
  for (const name of SAMPLE_COLLECTIONS) {
    for (const { id, data: doc } of data[name]) ops.push((b) => b.set(user.collection(name).doc(id), name === 'invoices' ? { ...doc, userId: uid } : doc));
  }
  for (const { id, data: inv } of data.invoices) {
    ops.push((b) => b.set(user.collection(CLAIMS).doc(numberKey(inv.invoiceNumber)), { invoiceId: id, invoiceNumber: inv.invoiceNumber, sample: true, createdAt: inv.createdAt }));
  }
  await commitInChunks(db, ops);
  return Object.fromEntries(SAMPLE_COLLECTIONS.map((n) => [n, data[n].length]));
}

/** Deletes every document in the account's business collections (demo reset only). */
async function wipeAccountData(db, uid) {
  const user = db.collection('users').doc(uid);
  for (const col of await user.listCollections()) {
    for (;;) {
      const snap = await col.limit(400).get();
      if (snap.empty) break;
      await commitInChunks(db, snap.docs.map((d) => (b) => b.delete(d.ref)));
    }
  }
}

module.exports = { buildSampleData, seedSampleData, clearSampleData, wipeAccountData, gstin, SAMPLE_COLLECTIONS };
