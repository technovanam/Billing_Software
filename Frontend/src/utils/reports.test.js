// Run with: node --test src/utils/reports.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEntries, ledgerBalances } from "./accounting.js";
import { cashFlow, ratioAnalysis, monthlyRegister, interestOnOverdue, exceptionReports, booksCheck } from "./reports.js";
import { receivablesAgeing } from "./ageing.js";

const customer = { id: "c1", name: "Kaveri Textiles", creditLimit: 500, openingBalance: 2000 };
const supplier = { id: "s1", name: "Steel Mart", openingBalance: 1000 };
const FY = { from: "2026-04-01", to: "2027-03-31" };

// One of every kind of voucher the app posts.
const data = {
  customers: [customer],
  suppliers: [supplier],
  accounts: [
    { id: "a1", kind: "account", name: "HDFC Current", group: "Bank Accounts", openingBalance: 50000, openingSide: "Dr" },
    { id: "a2", kind: "account", name: "Owner Capital", group: "Capital Account", openingBalance: 40000, openingSide: "Cr" },
    { id: "a3", kind: "account", name: "Term Loan", group: "Loans (Liability)", openingBalance: 0 },
    { id: "a4", kind: "account", name: "Machinery", group: "Fixed Assets", openingBalance: 0 },
  ],
  invoices: [
    { id: "i1", invoiceNumber: "001", invoiceDate: "2026-04-10", dueDate: "2026-04-25", status: "Unpaid", clientId: "c1", client: customer, gstVersion: 2, isInterState: false, isGstEnabled: true, items: [{ quantity: 10, rate: 100, gstRate: 18 }], tdsAmount: 20, paidAmount: 500 },
    { id: "i2", invoiceNumber: "002", invoiceDate: "2026-05-02", dueDate: "2026-05-17", status: "Unpaid", clientId: "c1", client: customer, gstVersion: 2, isInterState: true, isGstEnabled: true, items: [{ quantity: 3, rate: 333.33, gstRate: 12 }] },
    { id: "i3", invoiceNumber: "003", invoiceDate: "2026-05-03", status: "Cancelled", clientId: "c1", client: customer, items: [{ quantity: 1, rate: 5000, gstRate: 18 }] },
  ],
  payments: [{ id: "p1", invoiceId: "i1", amount: 500, method: "Cash", paymentDate: "2026-04-15" }, { id: "p2", invoiceId: "i2", amount: 300, method: "NEFT", account: "HDFC Current", paymentDate: "2026-05-20" }],
  advances: [{ id: "ad1", voucherNumber: "ADV-1", voucherDate: "2026-06-01", party: customer, partyId: "c1", amount: 1180, method: "UPI", gstVersion: 2, isInterState: false, isGstEnabled: true, items: [{ quantity: 1, rate: 1000, gstRate: 18 }] }],
  creditNotes: [{ id: "cn1", voucherNumber: "CN-1", voucherDate: "2026-04-20", party: customer, partyId: "c1", gstVersion: 2, isInterState: false, isGstEnabled: true, items: [{ quantity: 1, rate: 100, gstRate: 18 }] }],
  purchases: [
    { id: "pu1", voucherNumber: "PUR-1", voucherDate: "2026-04-05", supplierBillNumber: "B-1", party: supplier, partyId: "s1", gstVersion: 2, isInterState: true, isGstEnabled: true, items: [{ quantity: 5, rate: 80, gstRate: 12 }], paidAmount: 200, paymentMethod: "NEFT" },
    { id: "pu2", voucherNumber: "PUR-2", voucherDate: "2026-06-05", supplierBillNumber: "B-2", party: supplier, partyId: "s1", gstVersion: 2, isInterState: false, isGstEnabled: true, reverseCharge: true, items: [{ quantity: 1, rate: 1000, gstRate: 5 }] },
  ],
  debitNotes: [{ id: "dn1", voucherNumber: "DN-1", voucherDate: "2026-04-25", party: supplier, partyId: "s1", gstVersion: 2, isInterState: true, isGstEnabled: true, items: [{ quantity: 1, rate: 80, gstRate: 12 }] }],
  expenses: [{ id: "e1", category: "Rent", amount: 300, expenseDate: "2026-04-30" }],
  journals: [
    { id: "j1", voucherType: "Contra", voucherDate: "2026-05-01", lines: [{ ledger: "Cash", group: "Cash-in-Hand", dr: 1000 }, { ledger: "HDFC Current", group: "Bank Accounts", cr: 1000 }] },
    { id: "j2", voucherType: "Payment", voucherDate: "2026-07-01", lines: [{ ledger: "Machinery", group: "Fixed Assets", dr: 20000 }, { ledger: "HDFC Current", group: "Bank Accounts", cr: 20000 }] },
    { id: "j3", voucherType: "Receipt", voucherDate: "2026-07-02", lines: [{ ledger: "HDFC Current", group: "Bank Accounts", dr: 15000 }, { ledger: "Term Loan", group: "Loans (Liability)", cr: 15000 }] },
  ],
  payrollRuns: [{ id: "pr1", ym: "2026-08", totals: { gross: 30000, pfEmployee: 1800, pfEmployer: 1800, esiEmployee: 0, esiEmployer: 0, professionalTax: 200, tds: 0, netPay: 28000 } }],
};

const entries = buildEntries(data);
const stock = { initial: 0, closing: 0 };

test("books balance check passes for every kind of voucher", () => {
  const check = booksCheck(entries, FY, stock);
  for (const c of check.checks) if (!c.warn) assert.ok(c.ok, `${c.label}: ${c.detail}`);
  assert.equal(check.unbalanced.length, 0);
  assert.equal(check.ok, true);
});

test("an unbalanced voucher is caught", () => {
  const bad = [...entries, { id: "x", date: "2026-05-05", type: "Journal", number: "X", party: "", lines: [{ ledger: "Cash", group: "Cash-in-Hand", dr: 100, cr: 0 }, { ledger: "Sales", group: "Sales Accounts", dr: 0, cr: 90 }] }];
  const check = booksCheck(bad, FY, stock);
  assert.equal(check.ok, false);
  assert.equal(check.unbalanced[0].diff, 10);
});

test("cash flow ties to the cash and bank ledgers", () => {
  const cf = cashFlow(entries, FY);
  assert.equal(cf.tallies, true);
  // Contra moves money between cash and bank and is not a flow.
  assert.ok(!cf.sections.Operating.rows.some((r) => r.group === "Cash-in-Hand" || r.group === "Bank Accounts"));
  assert.equal(cf.sections.Investing.net, -20000);
  assert.equal(cf.sections.Financing.net, 15000);
  assert.equal(cf.opening, 50000);
  const money = ledgerBalances(entries, { to: FY.to }).filter((b) => b.group === "Cash-in-Hand" || b.group === "Bank Accounts").reduce((s, b) => s + b.balance, 0);
  assert.equal(cf.closing, Math.round(money * 100) / 100);
});

test("ratio analysis reads the statements", () => {
  const r = ratioAnalysis(entries, FY, { opening: 0, closing: 0 });
  const get = (list, label) => list.find((x) => x.label === label).value;
  assert.ok(get(r.principal, "Sales Accounts") > 0);
  assert.ok(get(r.ratios, "Current Ratio") > 0);
  assert.equal(get(r.ratios, "Inventory Turnover"), null); // no stock
  assert.ok(get(r.ratios, "Debt / Equity Ratio") > 0);
});

test("sales register is month-wise and nets credit notes", () => {
  const reg = monthlyRegister(entries, ["Sales", "Credit Note"], FY);
  assert.equal(reg.months.length, 12);
  const apr = reg.months.find((m) => m.month === "2026-04");
  assert.equal(apr.taxable, 1000 - 100);
  assert.equal(apr.tax, 180 - 18);
  assert.equal(apr.vouchers, 2);
  const may = reg.months.find((m) => m.month === "2026-05");
  assert.equal(may.vouchers, 1); // cancelled invoice left out
});

test("interest on overdue bills", () => {
  const ageing = receivablesAgeing(data.invoices, "2026-07-24");
  const res = interestOnOverdue(ageing, 18);
  const bill = res.rows[0].bills.find((b) => b.number === "001");
  // 1180 − 500 paid − 20 TDS = 660 overdue 90 days @18% p.a.
  assert.equal(bill.balance, 660);
  assert.equal(bill.interestDays, 90);
  assert.equal(bill.interest, Math.round(660 * 0.18 * (90 / 365) * 100) / 100);
  assert.ok(res.total > 0);
});

test("exception reports", () => {
  const ageing = receivablesAgeing(data.invoices, "2026-07-24");
  const ex = exceptionReports({
    entries,
    stockRows: [{ productId: "x1", name: "Bolt", unit: "pcs", closing: -2 }, { productId: "x2", name: "Nut", unit: "pcs", closing: 4 }],
    products: [{ id: "x1", name: "Bolt", reorderLevel: 0 }, { id: "x2", name: "Nut", reorderLevel: 10, unit: "pcs" }],
    customers: data.customers,
    receivables: ageing,
    asOn: FY.to,
  });
  assert.equal(ex.negativeStock[0].name, "Bolt");
  assert.equal(ex.reorder[0].shortBy, 6);
  assert.equal(ex.creditLimit[0].party, "Kaveri Textiles");
  assert.ok(ex.creditLimit[0].over > 0);
});

test("credit limit check while billing", async () => {
  const { creditLimitStatus } = await import("./reports.js");
  const cust = { id: "c9", name: "Ramesh Traders", creditLimit: 10000 };
  const invoices = [
    { id: "a", clientId: "c9", amount: 6000, paidAmount: 1000, status: "Partially Paid" },
    { id: "b", clientId: "c9", amount: 3000, status: "Paid" },
    { id: "c", clientId: "c9", amount: 9000, status: "Draft" },
    { id: "d", clientId: "other", amount: 50000, status: "Unpaid" },
  ];
  const ok = creditLimitStatus(cust, invoices, 4000);
  assert.equal(ok.outstanding, 5000);
  assert.equal(ok.exceeded, false);
  const over = creditLimitStatus(cust, invoices, 6000);
  assert.equal(over.exceeded, true);
  assert.equal(over.over, 1000);
  assert.equal(creditLimitStatus({ id: "x" }, invoices, 1), null);
});
