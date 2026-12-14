// More Tally reports, read from the same postings as utils/accounting.js:
// Cash Flow, Ratio Analysis, month-wise Sales / Purchase registers, interest
// on overdue bills, exception reports and a books-balance check.
import { round2 } from "./gst.js";
import { GROUPS, inPeriod, ledgerBalances, profitAndLoss, trialBalance, balanceSheet } from "./accounting.js";

const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const MONEY_GROUPS = new Set(["Cash-in-Hand", "Bank Accounts"]);
const isMoney = (l) => MONEY_GROUPS.has(l.group);

// Cash flow section a counter ledger's group belongs to.
export function cashFlowSection(group) {
  if (group === "Fixed Assets") return "Investing";
  if (group === "Capital Account" || group === "Loans (Liability)") return "Financing";
  return "Operating";
}

function moneyBalance(entries, before) {
  let bal = 0;
  for (const e of entries) {
    if (before && e.date && e.date >= before) continue;
    if (!before && e.date) continue;
    for (const l of e.lines) if (isMoney(l)) bal += l.dr - l.cr;
  }
  return round2(bal);
}

// Cash Flow: every movement in cash/bank ledgers, split over the other side
// of the voucher (by group). Transfers between cash and bank (contra) net to
// nothing and are left out.
export function cashFlow(entries, period = {}) {
  const sections = { Operating: new Map(), Investing: new Map(), Financing: new Map() };
  let inflow = 0;
  let outflow = 0;
  for (const e of entries) {
    if (!e.date || !inPeriod(e.date, period)) continue;
    const net = e.lines.filter(isMoney).reduce((s, l) => s + l.dr - l.cr, 0);
    if (Math.abs(net) < 0.005) continue;
    const others = e.lines.filter((l) => !isMoney(l));
    const weight = others.reduce((s, l) => s + Math.abs(l.dr - l.cr), 0);
    if (!others.length || weight < 0.005) continue;
    if (net > 0) inflow += net;
    else outflow -= net;
    for (const l of others) {
      const share = net * (Math.abs(l.dr - l.cr) / weight);
      const sec = sections[cashFlowSection(l.group)];
      const cur = sec.get(l.group) || { group: l.group, inflow: 0, outflow: 0 };
      if (share > 0) cur.inflow += share;
      else cur.outflow -= share;
      sec.set(l.group, cur);
    }
  }
  const out = {};
  for (const [name, map] of Object.entries(sections)) {
    const rows = [...map.values()]
      .map((r) => ({ group: r.group, inflow: round2(r.inflow), outflow: round2(r.outflow), net: round2(r.inflow - r.outflow) }))
      .sort((a, b) => b.inflow + b.outflow - (a.inflow + a.outflow));
    out[name] = { rows, net: round2(rows.reduce((s, r) => s + r.net, 0)) };
  }
  const opening = period.from ? moneyBalance(entries, period.from) : moneyBalance(entries, null);
  const net = round2(inflow - outflow);
  const closing = round2(opening + net);
  // What the ledgers say, to prove the statement ties up.
  const ledgerClosing = round2(ledgerBalances(entries, { to: period.to }).filter((b) => MONEY_GROUPS.has(b.group)).reduce((s, b) => s + b.balance, 0));
  return { sections: out, inflow: round2(inflow), outflow: round2(outflow), net, opening, closing, ledgerClosing, tallies: Math.abs(closing - ledgerClosing) < 0.01 };
}

const daysIn = ({ from, to }) => {
  if (!from || !to) return 365;
  return Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1);
};
const pct = (a, b) => (Math.abs(b) < 0.005 ? null : round2((a / b) * 100));
const ratio = (a, b) => (Math.abs(b) < 0.005 ? null : round2(a / b));

// Tally's Ratio Analysis. `stock`: { opening, closing } stock values for the period.
export function ratioAnalysis(entries, period = {}, stock = { opening: 0, closing: 0 }) {
  const bal = ledgerBalances(entries, { to: period.to });
  const sumGroup = (g, sign = 1) => round2(bal.filter((b) => b.group === g).reduce((s, b) => s + sign * b.balance, 0));
  const pl = profitAndLoss(entries, period, { openingStock: stock.opening || 0, closingStock: stock.closing || 0 });

  const cash = sumGroup("Cash-in-Hand");
  const bank = sumGroup("Bank Accounts");
  const debtors = sumGroup("Sundry Debtors");
  const creditors = sumGroup("Sundry Creditors", -1);
  const closingStock = round2(stock.closing || 0);
  // Current assets / liabilities: every Dr balance under an asset-natured or
  // current group counts as an asset, every Cr balance as a liability.
  let currentAssets = closingStock;
  let currentLiabilities = 0;
  for (const b of bal) {
    const g = GROUPS[b.group];
    if (!g || g.statement !== "bs" || ["Fixed Assets", "Capital Account", "Loans (Liability)"].includes(b.group)) continue;
    if (b.balance > 0) currentAssets += b.balance;
    else currentLiabilities -= b.balance;
  }
  currentAssets = round2(currentAssets);
  currentLiabilities = round2(currentLiabilities);
  const loans = sumGroup("Loans (Liability)", -1);
  // Capital + profit carried to the balance sheet.
  const bsAll = profitAndLoss(entries, { to: period.to }, { openingStock: 0, closingStock: 0 });
  const equity = round2(sumGroup("Capital Account", -1) + bsAll.netProfit + closingStock);
  const workingCapital = round2(currentAssets - currentLiabilities);
  const cogs = round2(pl.openingStock + pl.purchases + pl.directExpenses - pl.closingStock);
  const avgStock = (n(stock.opening) + n(stock.closing)) / 2;
  const days = daysIn(period);

  return {
    principal: [
      { label: "Working Capital", value: workingCapital, hint: "Current assets − current liabilities" },
      { label: "Cash-in-Hand", value: cash },
      { label: "Bank Accounts", value: bank },
      { label: "Sundry Debtors", value: debtors, hint: "due till today" },
      { label: "Sundry Creditors", value: creditors, hint: "due till today" },
      { label: "Sales Accounts", value: pl.sales },
      { label: "Purchase Accounts", value: pl.purchases },
      { label: "Stock-in-Hand", value: closingStock },
      { label: "Nett Profit", value: pl.netProfit },
    ],
    ratios: [
      { label: "Current Ratio", value: ratio(currentAssets, currentLiabilities), unit: ": 1", hint: "Current assets ÷ current liabilities" },
      { label: "Quick Ratio", value: ratio(currentAssets - closingStock, currentLiabilities), unit: ": 1", hint: "(Current assets − stock) ÷ current liabilities" },
      { label: "Debt / Equity Ratio", value: ratio(loans, equity), unit: ": 1", hint: "Loans ÷ capital and reserves" },
      { label: "Gross Profit %", value: pct(pl.grossProfit, pl.sales), unit: "%" },
      { label: "Nett Profit %", value: pct(pl.netProfit, pl.sales), unit: "%" },
      { label: "Operating Cost %", value: pct(pl.sales - pl.netProfit, pl.sales), unit: "%", hint: "as percentage of sales" },
      { label: "Recv. Turnover in Days", value: pl.sales > 0 ? round2((debtors / pl.sales) * days) : null, unit: "days", hint: "payment performance of debtors" },
      { label: "Payable Turnover in Days", value: pl.purchases > 0 ? round2((creditors / pl.purchases) * days) : null, unit: "days" },
      { label: "Inventory Turnover", value: ratio(cogs, avgStock), unit: "times", hint: "Cost of goods sold ÷ average stock" },
      { label: "Wkg. Capital Turnover", value: ratio(pl.sales, workingCapital), unit: "times", hint: "Sales ÷ working capital" },
      { label: "Return on Wkg. Capital %", value: pct(pl.netProfit, workingCapital), unit: "%" },
      { label: "Return on Investment %", value: pct(pl.netProfit, equity), unit: "%", hint: "Nett profit ÷ capital and reserves" },
    ],
  };
}

// Month-wise register (Tally: Sales Register / Purchase Register) for the
// given voucher types, in financial-year month order.
export function monthlyRegister(entries, types, period = {}) {
  const wanted = new Set(types);
  const months = new Map();
  if (period.from && period.to) {
    const [fy, fm] = period.from.split("-").map(Number);
    const [ty, tm] = period.to.split("-").map(Number);
    for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? ((m = 1), y++) : m++) {
      const k = `${y}-${String(m).padStart(2, "0")}`;
      months.set(k, { month: k, vouchers: 0, taxable: 0, tax: 0, total: 0 });
      if (months.size > 240) break;
    }
  }
  const rows = [];
  for (const e of entries) {
    if (!e.date || !wanted.has(e.type) || !inPeriod(e.date, period)) continue;
    const k = e.date.slice(0, 7);
    const cur = months.get(k) || { month: k, vouchers: 0, taxable: 0, tax: 0, total: 0 };
    // Notes reduce the register they belong to.
    const sign = e.type === "Credit Note" || e.type === "Debit Note" ? -1 : 1;
    const taxable = e.lines.filter((l) => l.group === "Sales Accounts" || l.group === "Purchase Accounts").reduce((s, l) => s + Math.abs(l.dr - l.cr), 0);
    const tax = e.lines.filter((l) => l.group === "Duties & Taxes" && l.ledger !== "RCM Tax Payable").reduce((s, l) => s + Math.abs(l.dr - l.cr), 0);
    const party = e.lines.find((l) => l.group === "Sundry Debtors" || l.group === "Sundry Creditors");
    const total = party ? Math.abs(party.dr - party.cr) : e.lines.reduce((s, l) => s + l.dr, 0);
    cur.vouchers += 1;
    cur.taxable = round2(cur.taxable + sign * taxable);
    cur.tax = round2(cur.tax + sign * tax);
    cur.total = round2(cur.total + sign * total);
    months.set(k, cur);
    rows.push({ id: e.id, date: e.date, type: e.type, number: e.number, party: e.party, taxable: round2(sign * taxable), tax: round2(sign * tax), total: round2(sign * total) });
  }
  const list = [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
  const totals = list.reduce((t, m) => ({ vouchers: t.vouchers + m.vouchers, taxable: round2(t.taxable + m.taxable), tax: round2(t.tax + m.tax), total: round2(t.total + m.total) }), { vouchers: 0, taxable: 0, tax: 0, total: 0 });
  return { months: list, vouchers: rows, totals };
}

// Simple interest on overdue bills (Tally: interest calculation on bill-wise
// outstandings). `ageing` is the result of receivablesAgeing/payablesAgeing.
export function interestOnOverdue(ageing, ratePct, { graceDays = 0, daysInYear = 365 } = {}) {
  const rate = n(ratePct) / 100;
  let total = 0;
  const rows = ageing.rows.map((r) => {
    const bills = r.bills.map((b) => {
      const days = Math.max(0, n(b.overdueDays) - graceDays);
      const interest = round2(b.balance * rate * (days / daysInYear));
      return { ...b, interestDays: days, interest };
    });
    const sum = round2(bills.reduce((s, b) => s + b.interest, 0));
    total += sum;
    return { ...r, bills, interest: sum };
  });
  return { rows, total: round2(total) };
}

// Exception reports: negative stock, items at/below reorder level, customers
// over their credit limit, and cash/bank ledgers in the red.
export function exceptionReports({ entries = [], stockRows = [], products = [], customers = [], receivables = { rows: [] }, asOn } = {}) {
  const closingById = new Map(stockRows.map((r) => [r.productId, r]));
  const negativeStock = stockRows.filter((r) => r.closing < 0).map((r) => ({ name: r.name, unit: r.unit, closing: r.closing }));
  const reorder = products
    .filter((p) => n(p.reorderLevel) > 0)
    .map((p) => {
      const closing = closingById.get(p.id)?.closing ?? n(p.openingStock);
      return { name: p.name, unit: p.unit || "", closing: round2(closing), reorderLevel: n(p.reorderLevel), minOrderQty: n(p.minOrderQty), shortBy: round2(n(p.reorderLevel) - closing) };
    })
    .filter((r) => r.closing <= r.reorderLevel)
    .sort((a, b) => b.shortBy - a.shortBy);
  const custByKey = new Map();
  for (const c of customers) {
    custByKey.set(c.id, c);
    if (c.name) custByKey.set(c.name, c);
  }
  const creditLimit = [];
  for (const r of receivables.rows || []) {
    const c = custByKey.get(r.bills?.[0]?.partyKey) || custByKey.get(r.party);
    const limit = n(c?.creditLimit);
    if (limit > 0 && r.total > limit) creditLimit.push({ party: r.party, limit, outstanding: r.total, over: round2(r.total - limit) });
  }
  const negativeCash = ledgerBalances(entries, { to: asOn })
    .filter((b) => MONEY_GROUPS.has(b.group) && b.balance < -0.005)
    .map((b) => ({ ledger: b.ledger, group: b.group, balance: b.balance }));
  return { negativeStock, reorder, creditLimit, negativeCash, count: negativeStock.length + reorder.length + creditLimit.length + negativeCash.length };
}

// Books balance check: proves the double entry is intact for the period.
export function booksCheck(entries, period = {}, stock = { initial: 0, closing: 0 }) {
  const unbalanced = entries
    .map((e) => ({ e, dr: round2(e.lines.reduce((s, l) => s + l.dr, 0)), cr: round2(e.lines.reduce((s, l) => s + l.cr, 0)) }))
    .filter((x) => Math.abs(x.dr - x.cr) >= 0.01)
    .map(({ e, dr, cr }) => ({ id: e.id, date: e.date, type: e.type, number: e.number, party: e.party, dr, cr, diff: round2(dr - cr) }));
  const undated = entries.filter((e) => !e.date && e.type !== "Opening").map((e) => ({ id: e.id, type: e.type, number: e.number, party: e.party }));
  const unknownGroups = [...new Set(entries.flatMap((e) => e.lines.map((l) => l.group)).filter((g) => !GROUPS[g]))];
  const tb = trialBalance(entries, { to: period.to });
  const bs = balanceSheet(entries, period, stock);
  const openingDiff = round2(ledgerBalances(entries).find((b) => b.ledger === "Opening Balance Difference")?.balance || 0);
  const cf = cashFlow(entries, period);
  const checks = [
    { key: "vouchers", label: "Every voucher has equal debit and credit", ok: unbalanced.length === 0, detail: unbalanced.length ? `${unbalanced.length} voucher(s) out of balance` : `${entries.length} vouchers checked` },
    { key: "tb", label: "Trial Balance agrees", ok: tb.balanced, detail: `Dr ${tb.totalDebit.toFixed(2)} · Cr ${tb.totalCredit.toFixed(2)}` },
    { key: "bs", label: "Balance Sheet agrees", ok: bs.balanced, detail: `Assets ${bs.totalAssets.toFixed(2)} · Liabilities ${bs.totalLiabilities.toFixed(2)}` },
    { key: "cash", label: "Cash Flow closing equals cash & bank balances", ok: cf.tallies, detail: `Statement ${cf.closing.toFixed(2)} · Ledgers ${cf.ledgerClosing.toFixed(2)}` },
    { key: "groups", label: "Every ledger sits under a known group", ok: unknownGroups.length === 0, detail: unknownGroups.length ? unknownGroups.join(", ") : "All groups recognised" },
    { key: "dates", label: "Every voucher has a date", ok: undated.length === 0, detail: undated.length ? `${undated.length} voucher(s) without a date` : "All dated" },
    { key: "opening", label: "No difference in opening balances", ok: Math.abs(openingDiff) < 0.01, warn: true, detail: Math.abs(openingDiff) < 0.01 ? "Opening balances match" : `Difference of ${Math.abs(openingDiff).toFixed(2)} ${openingDiff > 0 ? "Dr" : "Cr"} carried in "Opening Balance Difference"` },
  ];
  return { checks, ok: checks.every((c) => c.ok || c.warn), unbalanced, undated };
}

// Credit limit check while billing a customer: what they already owe on
// unpaid bills plus this bill, against the limit on their profile.
export function creditLimitStatus(customer, invoices = [], billAmount = 0, { excludeId } = {}) {
  const limit = n(customer?.creditLimit);
  if (!customer || limit <= 0) return null;
  const mine = invoices.filter((inv) => inv.id !== excludeId && (inv.clientId === customer.id || (!inv.clientId && inv.client?.name === customer.name)));
  let outstanding = 0;
  for (const inv of mine) {
    if (/^(draft|cancelled|paid)$/i.test(String(inv.status || ""))) continue;
    outstanding += Math.max(0, n(inv.amount) - n(inv.paidAmount ?? inv.received) - n(inv.tdsAmount) - n(inv.creditedAmount) - n(inv.advanceAdjusted));
  }
  outstanding += n(customer.openingBalance);
  const after = round2(outstanding + n(billAmount));
  return { limit, outstanding: round2(outstanding), after, over: round2(Math.max(0, after - limit)), exceeded: after > limit + 0.005 };
}
