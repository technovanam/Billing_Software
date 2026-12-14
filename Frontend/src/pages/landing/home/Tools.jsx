/**
 * Two hands-on sections:
 *  - GstCalculator: type an amount, pick a rate and supply type; the tax
 *    split, total, amount in words and a stacked bar update live.
 *  - Assistant: a chat that types itself when it comes into view; the
 *    question chips replay it with a different answer.
 */
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bot, Send, Sparkles } from "lucide-react";
import { EASE, WRAP, NAVY, Kicker, Heading, Lead, Counter, amountInWords, useSeen, useTyped } from "./shared";

/* ================================================================== */
/* GST calculator                                                      */
/* ================================================================== */
const RATES = [5, 12, 18, 28];
const money = (n) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function GstCalculator() {
  const [raw, setRaw] = useState("100000");
  const [rate, setRate] = useState(18);
  const [inter, setInter] = useState(false);

  const amount = Math.min(Number(raw || 0), 99999999);
  const tax = (amount * rate) / 100;
  const total = amount + tax;
  const parts = inter
    ? [{ label: `IGST ${rate}%`, value: tax, cls: "bg-blue-400" }]
    : [
        { label: `CGST ${rate / 2}%`, value: tax / 2, cls: "bg-blue-400" },
        { label: `SGST ${rate / 2}%`, value: tax / 2, cls: "bg-sky-300" },
      ];

  return (
    <section className="relative py-28 text-white overflow-hidden" style={{ backgroundColor: NAVY }}>
      <div className="absolute -left-40 top-20 w-[520px] h-[520px] rounded-full bg-blue-600/25 blur-[140px] pointer-events-none" />
      <div className={`relative ${WRAP} grid lg:grid-cols-[0.9fr_1.1fr] gap-14 items-center`}>
        <div>
          <Kicker dark>
            Try it
          </Kicker>
          <Heading dark text="Work out GST in *seconds." className="mt-3" />
          <Lead dark className="mt-5 max-w-md">
            This is the same maths Bill AI runs on every invoice. Change the amount, rate or place of supply and watch the split update.
          </Lead>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: EASE }}
          className="rounded-[28px] bg-white/[0.04] border border-white/10 backdrop-blur-xl p-6 sm:p-8 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)]"
        >
          {/* amount */}
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400" htmlFor="gst-amount">
            Taxable amount
          </label>
          <div className="mt-2 flex items-center rounded-2xl bg-white/5 border border-white/10 focus-within:border-blue-500 transition-colors px-4">
            <span className="text-2xl text-slate-400">₹</span>
            <input
              id="gst-amount"
              inputMode="decimal"
              autoComplete="off"
              value={Number(raw || 0).toLocaleString("en-IN")}
              onChange={(e) => setRaw(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
              className="w-full bg-transparent py-4 pl-2 text-3xl font-semibold tabular-nums text-white outline-none"
            />
          </div>

          <div className="mt-6 grid sm:grid-cols-2 gap-5">
            {/* rate pills */}
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">GST rate</p>
              <div className="mt-2 relative grid grid-cols-4 rounded-xl bg-white/5 border border-white/10 p-1" role="radiogroup" aria-label="GST rate">
                {RATES.map((r) => (
                  <button key={r} type="button" role="radio" aria-checked={rate === r} onClick={() => setRate(r)} className="relative h-10 rounded-lg text-sm font-semibold cursor-pointer">
                    {rate === r && <motion.span layoutId="gst-rate" className="absolute inset-0 rounded-lg bg-blue-600" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                    <span className={`relative ${rate === r ? "text-white" : "text-slate-300"}`}>{r}%</span>
                  </button>
                ))}
              </div>
            </div>
            {/* supply switch */}
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Place of supply</p>
              <button
                type="button"
                role="switch"
                aria-checked={inter}
                onClick={() => setInter((v) => !v)}
                className="mt-2 relative w-full grid grid-cols-2 rounded-xl bg-white/5 border border-white/10 p-1 text-sm font-semibold cursor-pointer"
              >
                <motion.span
                  className="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg bg-blue-600"
                  animate={{ left: inter ? "calc(50% + 0px)" : "4px" }}
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
                <span className={`relative h-10 flex items-center justify-center ${!inter ? "text-white" : "text-slate-300"}`}>Same state</span>
                <span className={`relative h-10 flex items-center justify-center ${inter ? "text-white" : "text-slate-300"}`}>Other state</span>
              </button>
            </div>
          </div>

          {/* bar */}
          <div className="mt-8 h-4 rounded-full bg-white/5 overflow-hidden flex">
            <motion.span className="h-full bg-white/80" animate={{ width: `${(100 * amount) / (total || 1)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
            {parts.map((pt) => (
              <motion.span key={pt.label} className={`h-full ${pt.cls}`} animate={{ width: `${(100 * pt.value) / (total || 1)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
            ))}
          </div>

          {/* results */}
          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="flex items-center gap-2 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-white/80" />
                Taxable value
              </dt>
              <dd className="tabular-nums">{money(amount)}</dd>
            </div>
            <AnimatePresence initial={false}>
              {parts.map((pt) => (
                <motion.div key={pt.label.split(" ")[0]} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex justify-between overflow-hidden">
                  <dt className="flex items-center gap-2 text-slate-300">
                    <span className={`w-2.5 h-2.5 rounded-full ${pt.cls}`} />
                    {pt.label}
                  </dt>
                  <dd>
                    <Counter value={pt.value} format={money} />
                  </dd>
                </motion.div>
              ))}
            </AnimatePresence>
            <div className="flex justify-between items-baseline border-t border-white/10 pt-4">
              <dt className="font-semibold">Invoice total</dt>
              <dd className="text-3xl font-semibold">
                <Counter value={total} format={money} />
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-slate-400">
            In words: <span className="text-slate-200">Rupees {amountInWords(total)} Only</span>
          </p>
        </motion.div>
      </div>
    </section>
  );
}

/* ================================================================== */
/* AI assistant                                                        */
/* ================================================================== */
const QA = [
  {
    q: "Who owes me money?",
    intro: "3 clients have pending balances, ₹32,400 in total:",
    rows: [
      ["Sri Lakshmi Traders", "₹18,200", "text-red-600"],
      ["Kaveri Textiles", "₹9,650", "text-red-600"],
      ["Arun Electricals", "₹4,550", "text-red-600"],
    ],
  },
  {
    q: "Today's sales?",
    intro: "You billed ₹64,900 across 5 invoices today, up 12% on your daily average.",
    rows: [
      ["Paid", "₹41,300", "text-emerald-600"],
      ["Pending", "₹23,600", "text-amber-600"],
    ],
  },
  {
    q: "GST this month?",
    intro: "Output GST for this month so far:",
    rows: [
      ["CGST", "₹21,420", "text-slate-900"],
      ["SGST", "₹21,420", "text-slate-900"],
      ["IGST", "₹8,100", "text-slate-900"],
    ],
  },
  {
    q: "Top product?",
    intro: "MS Steel Brackets is your top seller this quarter:",
    rows: [
      ["Units sold", "1,240", "text-slate-900"],
      ["Revenue", "₹14,88,000", "text-blue-600"],
    ],
  },
];

function Answer({ qa }) {
  const [stage, setStage] = useState(0); // 0 typing dots, 1 text
  useEffect(() => {
    setStage(0);
    const t = setTimeout(() => setStage(1), 800);
    return () => clearTimeout(t);
  }, [qa]);
  const text = useTyped(qa.intro, stage === 1, 18);
  const done = text.length === qa.intro.length;
  return (
    <div className="flex gap-2.5">
      <span className="shrink-0 w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white">
        <Bot className="w-4 h-4" />
      </span>
      <div className="rounded-2xl rounded-tl-sm bg-slate-100 px-4 py-3 text-sm text-slate-700 max-w-[85%] min-w-[120px]">
        {stage === 0 ? (
          <span className="flex gap-1 py-1">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="w-2 h-2 rounded-full bg-slate-400" animate={{ y: [0, -5, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
            ))}
          </span>
        ) : (
          <>
            <p>{text}</p>
            {done && (
              <ul className="mt-2.5 space-y-1.5">
                {qa.rows.map(([a, b, c], i) => (
                  <motion.li key={a} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="flex justify-between gap-8 text-xs">
                    <span className="text-slate-500">{a}</span>
                    <span className={`font-semibold tabular-nums ${c}`}>{b}</span>
                  </motion.li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function Assistant() {
  const [ref, seen] = useSeen(0.5);
  const [active, setActive] = useState(0);
  const [run, setRun] = useState(0);
  const qa = QA[active];
  const ask = (i) => {
    setActive(i);
    setRun((r) => r + 1);
  };

  return (
    <section id="ai-assistant" className="py-28 bg-white">
      <div className={`${WRAP} grid lg:grid-cols-2 gap-14 items-center`}>
        <div>
          <Kicker>AI Assistant</Kicker>
          <Heading text="Ask your billing data *anything." className="mt-3" />
          <Lead className="mt-5 max-w-md">It reads your live invoices, payments and products, and answers in plain language. Tap a question to try it.</Lead>
          <div className="mt-8 flex flex-wrap gap-2">
            {QA.map((item, i) => (
              <button
                key={item.q}
                type="button"
                onClick={() => ask(i)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium border transition-colors cursor-pointer ${
                  active === i ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-300 text-slate-700 hover:border-slate-900"
                }`}
              >
                <Sparkles className={`w-3.5 h-3.5 ${active === i ? "text-blue-400" : "text-blue-600"}`} />
                {item.q}
              </button>
            ))}
          </div>
        </div>

        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 40, rotate: -1.5 }}
          whileInView={{ opacity: 1, y: 0, rotate: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.8, ease: EASE }}
          className="rounded-[28px] border border-slate-200 bg-white shadow-[0_40px_80px_-35px_rgba(15,23,42,0.35)] overflow-hidden"
        >
          <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50">
            <span className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white">
              <Bot className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Billing Assistant</p>
              <p className="text-xs text-emerald-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Reading live data
              </p>
            </div>
          </div>
          <div className="p-5 min-h-[300px] space-y-4">
            {seen && (
              <AnimatePresence mode="wait">
                <motion.div key={`${active}-${run}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                  <motion.p
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="ml-auto w-max max-w-[80%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-2.5 text-sm"
                  >
                    {qa.q}
                  </motion.p>
                  <Answer qa={qa} />
                </motion.div>
              </AnimatePresence>
            )}
          </div>
          <div className="mx-5 mb-5 flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3">
            <span className="flex-1 text-sm text-slate-400">Ask about sales, GST, customers…</span>
            <Send className="w-4 h-4 text-blue-600" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
