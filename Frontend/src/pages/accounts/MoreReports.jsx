// Tally reports beyond the core statements: Cash Flow, Ratio Analysis,
// Sales / Purchase registers, Exceptions and the books balance check.
// Figures come from utils/reports.js.
import React, { useMemo, useState } from "react";
import { CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { cashFlow, ratioAnalysis, monthlyRegister, exceptionReports, booksCheck } from "../../utils/reports.js";
import { receivablesAgeing } from "../../utils/ageing.js";
import { Card, CsvButton, BalanceBadge } from "./ReportKit";
import { money, blankIfZero, downloadCsv } from "./reportFormat.js";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthLabel = (ym) => `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

function Empty({ children }) {
  return <p className="px-4 py-12 text-center text-sm text-gray-500">{children}</p>;
}

/* ─── Cash Flow ─────────────────────────────────────────────────────────── */

export function CashFlowView({ entries, period }) {
  const cf = useMemo(() => cashFlow(entries, period), [entries, period]);
  const sections = ["Operating", "Investing", "Financing"];
  return (
    <Card
      title={`Cash Flow · ${period.from || "start"} to ${period.to || "today"}`}
      actions={
        <>
          <BalanceBadge ok={cf.tallies} label={cf.tallies ? "Agrees with cash & bank" : "Does not agree with ledgers"} />
          <CsvButton
            onClick={() =>
              downloadCsv("cash-flow.csv", [
                ["Activity", "Group", "Inflow", "Outflow", "Net"],
                ...sections.flatMap((s) => cf.sections[s].rows.map((r) => [s, r.group, r.inflow, r.outflow, r.net])),
                ["", "Opening cash & bank", "", "", cf.opening],
                ["", "Net flow", cf.inflow, cf.outflow, cf.net],
                ["", "Closing cash & bank", "", "", cf.closing],
              ])
            }
          />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm tabular-nums">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2.5 text-left">Particulars</th>
              <th className="w-40 px-4 py-2.5 text-right">Inflow</th>
              <th className="w-40 px-4 py-2.5 text-right">Outflow</th>
              <th className="w-40 px-4 py-2.5 text-right">Net</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-gray-200 bg-blue-50/50">
              <td className="px-4 py-2.5 font-semibold text-gray-900">Opening cash & bank balance</td>
              <td />
              <td />
              <td className="px-4 py-2.5 text-right font-semibold">{money(cf.opening)}</td>
            </tr>
            {sections.map((s) => (
              <React.Fragment key={s}>
                <tr className="border-t border-gray-200 bg-slate-50">
                  <td className="px-4 py-2 font-bold text-gray-900">{s} activities</td>
                  <td />
                  <td />
                  <td className={`px-4 py-2 text-right font-bold ${cf.sections[s].net < 0 ? "text-red-600" : "text-gray-900"}`}>{money(cf.sections[s].net)}</td>
                </tr>
                {cf.sections[s].rows.map((r) => (
                  <tr key={r.group}>
                    <td className="px-4 py-1.5 pl-8 text-gray-700">{r.group}</td>
                    <td className="px-4 py-1.5 text-right text-green-700">{blankIfZero(r.inflow)}</td>
                    <td className="px-4 py-1.5 text-right text-red-600">{blankIfZero(r.outflow)}</td>
                    <td className="px-4 py-1.5 text-right text-gray-600">{money(r.net)}</td>
                  </tr>
                ))}
                {!cf.sections[s].rows.length && (
                  <tr>
                    <td colSpan={4} className="px-4 py-1.5 pl-8 text-xs text-gray-400">No movement</td>
                  </tr>
                )}
              </React.Fragment>
            ))}
            <tr className="border-t-2 border-gray-300 font-semibold">
              <td className="px-4 py-2.5">Net cash flow</td>
              <td className="px-4 py-2.5 text-right text-green-700">{money(cf.inflow)}</td>
              <td className="px-4 py-2.5 text-right text-red-600">{money(cf.outflow)}</td>
              <td className="px-4 py-2.5 text-right">{money(cf.net)}</td>
            </tr>
            <tr className="border-t-2 border-gray-900 text-base font-bold">
              <td className="px-4 py-3">Closing cash & bank balance</td>
              <td />
              <td />
              <td className="px-4 py-3 text-right">{money(cf.closing)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="border-t border-gray-200 px-4 py-3 text-xs text-gray-500">Contra entries (cash ↔ bank) are transfers, not flows, and are left out. Each receipt or payment is shown against the group of the other side of the voucher.</p>
    </Card>
  );
}

/* ─── Ratio Analysis ────────────────────────────────────────────────────── */

const showRatio = (r) => {
  if (r.value === null || r.value === undefined) return "—";
  if (r.unit === "%") return `${r.value.toFixed(2)} %`;
  if (r.unit === ": 1") return `${r.value.toFixed(2)} : 1`;
  return `${r.value.toFixed(2)} ${r.unit}`;
};

export function RatioView({ entries, period, stock }) {
  const r = useMemo(() => ratioAnalysis(entries, period, { opening: stock.totalOpening, closing: stock.totalClosing }), [entries, period, stock]);
  return (
    <Card
      title={`Ratio Analysis · ${period.from || "start"} to ${period.to || "today"}`}
      actions={<CsvButton onClick={() => downloadCsv("ratio-analysis.csv", [["Principal groups", "Amount"], ...r.principal.map((x) => [x.label, x.value]), [], ["Principal ratios", "Value"], ...r.ratios.map((x) => [x.label, showRatio(x)])])} />}
    >
      <div className="grid md:grid-cols-2 md:divide-x divide-gray-200">
        <div className="p-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-400">Principal groups</p>
          {r.principal.map((x) => (
            <div key={x.label} className="flex items-baseline justify-between gap-4 border-b border-gray-100 py-2 last:border-0">
              <span className="text-gray-700">
                {x.label}
                {x.hint && <span className="ml-1 text-xs text-gray-400">({x.hint})</span>}
              </span>
              <span className={`font-semibold tabular-nums ${x.value < 0 ? "text-red-600" : "text-gray-900"}`}>
                {money(Math.abs(x.value))} {x.value < 0 ? "Cr" : x.value > 0 ? "Dr" : ""}
              </span>
            </div>
          ))}
        </div>
        <div className="p-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-400">Principal ratios</p>
          {r.ratios.map((x) => (
            <div key={x.label} className="flex items-baseline justify-between gap-4 border-b border-gray-100 py-2 last:border-0">
              <span className="text-gray-700">
                {x.label}
                {x.hint && <span className="block text-xs text-gray-400">{x.hint}</span>}
              </span>
              <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">{showRatio(x)}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

/* ─── Sales / Purchase register ─────────────────────────────────────────── */

export function RegisterView({ entries, period, kind }) {
  const types = kind === "Sales" ? ["Sales", "Credit Note"] : ["Purchase", "Debit Note"];
  const reg = useMemo(() => monthlyRegister(entries, types, period), [entries, period, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState(null);
  const max = Math.max(1, ...reg.months.map((m) => Math.abs(m.total)));
  return (
    <Card
      title={`${kind} Register · ${reg.totals.vouchers} vouchers`}
      actions={
        <CsvButton
          onClick={() =>
            downloadCsv(`${kind.toLowerCase()}-register.csv`, [
              ["Date", "Type", "No.", "Party", "Taxable", "Tax", "Total"],
              ...reg.vouchers.map((v) => [v.date, v.type, v.number, v.party, v.taxable, v.tax, v.total]),
              ["", "", "", "Total", reg.totals.taxable, reg.totals.tax, reg.totals.total],
            ])
          }
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm tabular-nums">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2.5 text-left">Month</th>
              <th className="px-4 py-2.5 text-right">Vouchers</th>
              <th className="px-4 py-2.5 text-right">Taxable value</th>
              <th className="px-4 py-2.5 text-right">Tax</th>
              <th className="px-4 py-2.5 text-right">Total</th>
              <th className="w-40 px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {reg.months.map((m) => (
              <React.Fragment key={m.month}>
                <tr className={`${m.vouchers ? "cursor-pointer hover:bg-gray-50" : "text-gray-400"}`} onClick={() => m.vouchers && setOpen(open === m.month ? null : m.month)}>
                  <td className="px-4 py-2.5 font-medium">{monthLabel(m.month)}</td>
                  <td className="px-4 py-2.5 text-right">{m.vouchers || ""}</td>
                  <td className="px-4 py-2.5 text-right">{blankIfZero(m.taxable)}</td>
                  <td className="px-4 py-2.5 text-right">{blankIfZero(m.tax)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold">{blankIfZero(m.total)}</td>
                  <td className="px-4 py-2.5">
                    <div className="h-2 rounded-full bg-slate-100">
                      <div className={`h-2 rounded-full ${m.total < 0 ? "bg-red-400" : "bg-blue-500"}`} style={{ width: `${(Math.abs(m.total) / max) * 100}%` }} />
                    </div>
                  </td>
                </tr>
                {open === m.month &&
                  reg.vouchers
                    .filter((v) => v.date.startsWith(m.month))
                    .map((v) => (
                      <tr key={v.id} className="bg-slate-50 text-xs">
                        <td className="px-8 py-1.5 text-gray-700" colSpan={2}>
                          {v.date} · {v.type} {v.number} · {v.party}
                        </td>
                        <td className="px-4 py-1.5 text-right">{money(v.taxable)}</td>
                        <td className="px-4 py-1.5 text-right">{money(v.tax)}</td>
                        <td className="px-4 py-1.5 text-right">{money(v.total)}</td>
                        <td />
                      </tr>
                    ))}
              </React.Fragment>
            ))}
            {!reg.months.length && (
              <tr>
                <td colSpan={6}>
                  <Empty>No {kind.toLowerCase()} vouchers in this period.</Empty>
                </td>
              </tr>
            )}
            {reg.months.length > 0 && (
              <tr className="border-t-2 border-gray-900 font-bold">
                <td className="px-4 py-3">Grand Total</td>
                <td className="px-4 py-3 text-right">{reg.totals.vouchers}</td>
                <td className="px-4 py-3 text-right">{money(reg.totals.taxable)}</td>
                <td className="px-4 py-3 text-right">{money(reg.totals.tax)}</td>
                <td className="px-4 py-3 text-right">{money(reg.totals.total)}</td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="border-t border-gray-200 px-4 py-3 text-xs text-gray-500">{kind === "Sales" ? "Credit notes" : "Debit notes"} are deducted in the month they were raised. Click a month to see its vouchers.</p>
    </Card>
  );
}

/* ─── Exceptions ────────────────────────────────────────────────────────── */

function ExceptionBlock({ title, hint, rows, columns, empty }) {
  return (
    <div className="border-b border-gray-200 last:border-0">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="font-semibold text-gray-900">{title}</p>
          <p className="text-xs text-gray-500">{hint}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${rows.length ? "bg-amber-50 text-amber-700" : "bg-green-50 text-green-700"}`}>{rows.length ? `${rows.length} to review` : "None"}</span>
      </div>
      {rows.length > 0 ? (
        <div className="overflow-x-auto px-4 pb-4">
          <table className="w-full min-w-[560px] text-sm tabular-nums">
            <thead className="text-xs uppercase text-gray-500">
              <tr>
                {columns.map((c) => (
                  <th key={c.label} className={`py-2 ${c.right ? "text-right" : "text-left"}`}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c.label} className={`py-2 ${c.right ? "text-right" : ""} ${c.tone ? c.tone(r) : "text-gray-700"}`}>
                      {c.get(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 pb-4 text-xs text-gray-400">{empty}</p>
      )}
    </div>
  );
}

export function ExceptionsView({ entries, data, stock, asOn }) {
  const ex = useMemo(
    () => exceptionReports({ entries, stockRows: stock.rows, products: data.products || [], customers: data.customers || [], receivables: receivablesAgeing(data.invoices || [], asOn), asOn }),
    [entries, stock, data.products, data.customers, data.invoices, asOn]
  );
  const qty = (v, unit) => `${Number(v).toLocaleString("en-IN")} ${unit || ""}`.trim();
  return (
    <Card title={`Exception Reports as on ${asOn} · ${ex.count} to review`}>
      <ExceptionBlock
        title="Negative stock"
        hint="Items sold or used beyond what is on hand. Record the missing purchase or a stock journal."
        rows={ex.negativeStock}
        empty="No item has gone below zero."
        columns={[
          { label: "Item", get: (r) => r.name },
          { label: "Closing quantity", right: true, get: (r) => qty(r.closing, r.unit), tone: () => "text-red-600 font-semibold" },
        ]}
      />
      <ExceptionBlock
        title="Reorder status"
        hint="Items at or below the reorder level set on the product."
        rows={ex.reorder}
        empty="Nothing needs reordering (set a reorder level on products to track this)."
        columns={[
          { label: "Item", get: (r) => r.name },
          { label: "In stock", right: true, get: (r) => qty(r.closing, r.unit) },
          { label: "Reorder level", right: true, get: (r) => qty(r.reorderLevel, r.unit) },
          { label: "Order at least", right: true, get: (r) => qty(Math.max(r.shortBy, r.minOrderQty || 0), r.unit), tone: () => "text-amber-700 font-semibold" },
        ]}
      />
      <ExceptionBlock
        title="Credit limit exceeded"
        hint="Customers whose unpaid bills are above the credit limit on their profile."
        rows={ex.creditLimit}
        empty="Every customer is within their credit limit."
        columns={[
          { label: "Customer", get: (r) => r.party },
          { label: "Credit limit", right: true, get: (r) => money(r.limit) },
          { label: "Outstanding", right: true, get: (r) => money(r.outstanding) },
          { label: "Over by", right: true, get: (r) => money(r.over), tone: () => "text-red-600 font-semibold" },
        ]}
      />
      <ExceptionBlock
        title="Negative cash & bank balances"
        hint="Cash can never be negative, and a negative bank balance means an overdraft or a missing receipt."
        rows={ex.negativeCash}
        empty="All cash and bank ledgers are in credit."
        columns={[
          { label: "Ledger", get: (r) => r.ledger },
          { label: "Group", get: (r) => r.group },
          { label: "Balance", right: true, get: (r) => `${money(-r.balance)} Cr`, tone: () => "text-red-600 font-semibold" },
        ]}
      />
    </Card>
  );
}

/* ─── Balance check ─────────────────────────────────────────────────────── */

export function BalanceCheckView({ entries, period, stockAll }) {
  const res = useMemo(() => booksCheck(entries, period, stockAll), [entries, period, stockAll]);
  return (
    <Card title="Books Balance Check" actions={<BalanceBadge ok={res.ok} label={res.ok ? "Books are in balance" : "Needs attention"} />}>
      <ul className="divide-y divide-gray-100">
        {res.checks.map((c) => {
          const Icon = c.ok ? CheckCircle2 : c.warn ? Info : AlertTriangle;
          const tone = c.ok ? "text-green-600" : c.warn ? "text-amber-600" : "text-red-600";
          return (
            <li key={c.key} className="flex items-start gap-3 px-4 py-3">
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone}`} />
              <div className="min-w-0">
                <p className="font-medium text-gray-900">{c.label}</p>
                <p className="text-xs tabular-nums text-gray-500">{c.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {res.unbalanced.length > 0 && (
        <div className="overflow-x-auto border-t border-gray-200 px-4 py-3">
          <p className="mb-2 text-sm font-semibold text-red-700">Vouchers out of balance</p>
          <table className="w-full min-w-[560px] text-sm tabular-nums">
            <thead className="text-xs uppercase text-gray-500">
              <tr>
                <th className="py-1.5 text-left">Date</th>
                <th className="py-1.5 text-left">Voucher</th>
                <th className="py-1.5 text-right">Debit</th>
                <th className="py-1.5 text-right">Credit</th>
                <th className="py-1.5 text-right">Difference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {res.unbalanced.map((u) => (
                <tr key={u.id}>
                  <td className="py-1.5">{u.date}</td>
                  <td className="py-1.5">
                    {u.type} {u.number} · {u.party}
                  </td>
                  <td className="py-1.5 text-right">{money(u.dr)}</td>
                  <td className="py-1.5 text-right">{money(u.cr)}</td>
                  <td className="py-1.5 text-right font-semibold text-red-600">{money(u.diff)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-gray-200 px-4 py-3 text-xs text-gray-500">Runs every check Tally relies on: double entry per voucher, Trial Balance, Balance Sheet, cash position and opening balances.</p>
    </Card>
  );
}
