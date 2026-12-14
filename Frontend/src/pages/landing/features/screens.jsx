/**
 * One small animated app screen per feature area. Each plays its own
 * entrance animation when mounted, so swapping the key replays it.
 * Screens fill their parent; give the parent a fixed height.
 */
import { motion } from "framer-motion";
import { CheckCircle2, Send, ShieldCheck, Sparkles, CalendarClock, Upload } from "lucide-react";

const EASE = [0.22, 1, 0.36, 1];
const fadeUp = (i, base = 0.1) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: base + i * 0.08, ease: EASE },
});

function Invoicing({ dark }) {
  const rows = [
    ["Steel rods · HSN 7214", "₹24,000"],
    ["Binding wire · HSN 7217", "₹3,600"],
    ["CGST 9%", "₹2,484"],
    ["SGST 9%", "₹2,484"],
  ];
  return (
    <div className="h-full flex flex-col">
      <motion.div {...fadeUp(0)} className="flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-blue-500">TAX INVOICE</p>
          <p className={`mt-1 text-lg font-semibold ${dark ? "text-white" : "text-slate-900"}`}>INV-0143</p>
          <p className="text-xs text-slate-400">Sri Lakshmi Traders · 33AAGCS9012L1Z8</p>
        </div>
        <span className="rounded-full bg-blue-500/15 text-blue-500 px-2.5 py-1 text-[11px] font-semibold">Draft</span>
      </motion.div>
      <div className="mt-5 space-y-2.5 text-sm">
        {rows.map(([a, b], i) => (
          <motion.div key={a} {...fadeUp(i, 0.25)} className={`flex justify-between rounded-lg px-3 py-2 ${dark ? "bg-white/5" : "bg-slate-50"}`}>
            <span className={i > 1 ? "text-slate-400" : dark ? "text-slate-200" : "text-slate-700"}>{a}</span>
            <span className={`tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{b}</span>
          </motion.div>
        ))}
      </div>
      <motion.div {...fadeUp(5, 0.3)} className={`mt-auto pt-4 border-t border-dashed flex items-end justify-between ${dark ? "border-white/15" : "border-slate-200"}`}>
        <div>
          <p className="text-xs text-slate-400">Total · Thirty Two Thousand Five Hundred Sixty Eight</p>
          <p className={`text-2xl font-semibold ${dark ? "text-white" : "text-slate-900"}`}>₹32,568</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold px-3 py-2">
          <Send className="w-3.5 h-3.5" /> Send
        </span>
      </motion.div>
    </div>
  );
}

function Payments({ dark }) {
  const rows = [
    ["INV-0139", 100, "₹18,400"],
    ["INV-0140", 60, "₹9,650"],
    ["INV-0141", 35, "₹12,200"],
    ["INV-0142", 100, "₹6,300"],
  ];
  return (
    <div className="h-full flex flex-col">
      <motion.div {...fadeUp(0)} className="flex items-center gap-5">
        <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
          <circle cx="40" cy="40" r="32" fill="none" stroke={dark ? "rgba(255,255,255,0.1)" : "#e2e8f0"} strokeWidth="9" />
          <motion.circle cx="40" cy="40" r="32" fill="none" stroke="#10b981" strokeWidth="9" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 0.74 }} transition={{ duration: 1.2, delay: 0.2, ease: EASE }} />
        </svg>
        <div>
          <p className="text-xs text-slate-400">Collected this month</p>
          <p className={`text-2xl font-semibold ${dark ? "text-white" : "text-slate-900"}`}>₹46,550</p>
          <p className="text-xs text-emerald-500 font-medium">74% of billed</p>
        </div>
      </motion.div>
      <div className="mt-5 space-y-3">
        {rows.map(([n, pct, amt], i) => (
          <motion.div key={n} {...fadeUp(i, 0.3)}>
            <div className="flex justify-between text-sm">
              <span className={dark ? "text-slate-200" : "text-slate-700"}>{n}</span>
              <span className={`tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{amt}</span>
            </div>
            <div className={`mt-1.5 h-2 rounded-full overflow-hidden ${dark ? "bg-white/10" : "bg-slate-100"}`}>
              <motion.div className={`h-full rounded-full ${pct === 100 ? "bg-emerald-500" : "bg-amber-400"}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, delay: 0.4 + i * 0.1, ease: EASE }} />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function Customers({ dark }) {
  const rows = [
    ["KT", "Kaveri Textiles", "33AABCK1234F1Z5", "₹1,24,500", "bg-violet-500"],
    ["AE", "Arun Electricals", "33AAFCA5678K1Z2", "₹86,200", "bg-blue-500"],
    ["SL", "Sri Lakshmi Traders", "33AAGCS9012L1Z8", "₹72,940", "bg-amber-500"],
    ["MS", "Murugan Stores", "33AACFM3456P1Z9", "₹41,300", "bg-emerald-500"],
  ];
  return (
    <div className="h-full flex flex-col gap-2.5">
      {rows.map(([ini, name, gst, total, tint], i) => (
        <motion.div key={name} {...fadeUp(i)} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${dark ? "bg-white/5" : "bg-slate-50"}`}>
          <span className={`w-10 h-10 rounded-xl ${tint} text-white text-xs font-semibold flex items-center justify-center`}>{ini}</span>
          <span className="flex-1 min-w-0">
            <span className={`block text-sm font-medium truncate ${dark ? "text-white" : "text-slate-900"}`}>{name}</span>
            <span className="flex items-center gap-1 text-[11px] text-slate-400">
              <CheckCircle2 className="w-3 h-3 text-emerald-500" /> {gst}
            </span>
          </span>
          <span className={`text-sm font-semibold tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{total}</span>
        </motion.div>
      ))}
    </div>
  );
}

function Products({ dark }) {
  const items = [
    ["LED Panel 18W", "HSN 9405", "₹420", 72],
    ["Copper wire 1.5mm", "HSN 7408", "₹38", 18],
    ["MCB 32A", "HSN 8536", "₹265", 54],
    ["Switch board 6M", "HSN 8538", "₹190", 88],
  ];
  return (
    <div className="h-full grid grid-cols-2 gap-3">
      {items.map(([n, hsn, price, stock], i) => (
        <motion.div key={n} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, delay: 0.1 + i * 0.08, ease: EASE }} className={`rounded-xl p-3.5 flex flex-col ${dark ? "bg-white/5" : "bg-slate-50"}`}>
          <span className={`w-9 h-9 rounded-lg ${dark ? "bg-white/10" : "bg-white border border-slate-200"}`} />
          <p className={`mt-3 text-sm font-medium leading-tight ${dark ? "text-white" : "text-slate-900"}`}>{n}</p>
          <p className="text-[11px] text-slate-400">{hsn}</p>
          <div className="mt-auto pt-3 flex items-center justify-between">
            <span className={`text-sm font-semibold ${dark ? "text-white" : "text-slate-900"}`}>{price}</span>
            <span className={`text-[10px] font-semibold ${stock < 25 ? "text-red-500" : "text-slate-400"}`}>{stock < 25 ? "Low stock" : `${stock} left`}</span>
          </div>
          <div className={`mt-1.5 h-1.5 rounded-full overflow-hidden ${dark ? "bg-white/10" : "bg-slate-200"}`}>
            <motion.div className={`h-full ${stock < 25 ? "bg-red-500" : "bg-amber-400"}`} initial={{ width: 0 }} animate={{ width: `${stock}%` }} transition={{ duration: 0.8, delay: 0.4 + i * 0.08 }} />
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function Automation({ dark }) {
  const marked = [1, 15, 22];
  return (
    <div className="h-full flex gap-4">
      <motion.div {...fadeUp(0)} className={`w-[46%] rounded-xl p-3 ${dark ? "bg-white/5" : "bg-slate-50"}`}>
        <p className={`text-xs font-semibold flex items-center gap-1.5 ${dark ? "text-white" : "text-slate-900"}`}>
          <CalendarClock className="w-3.5 h-3.5 text-cyan-500" /> November
        </p>
        <div className="mt-3 grid grid-cols-7 gap-1">
          {Array.from({ length: 30 }, (_, d) => (
            <motion.span
              key={d}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, backgroundColor: marked.includes(d + 1) ? "#06b6d4" : "rgba(0,0,0,0)" }}
              transition={{ delay: 0.15 + d * 0.015 }}
              className={`aspect-square rounded-md text-[9px] flex items-center justify-center ${marked.includes(d + 1) ? "text-white font-semibold" : "text-slate-400"}`}
            >
              {d + 1}
            </motion.span>
          ))}
        </div>
      </motion.div>
      <div className="flex-1 space-y-2.5">
        {[
          ["Website AMC", "Monthly · 1 Nov", "₹4,500", "Active"],
          ["Cloud hosting", "Quarterly · 15 Nov", "₹12,000", "Active"],
          ["Support retainer", "Monthly · 22 Nov", "₹8,000", "Paused"],
        ].map(([n, s, v, b], i) => (
          <motion.div key={n} {...fadeUp(i, 0.3)} className={`rounded-xl px-3 py-2.5 ${dark ? "bg-white/5" : "bg-slate-50"}`}>
            <div className="flex justify-between text-sm">
              <span className={`font-medium ${dark ? "text-white" : "text-slate-900"}`}>{n}</span>
              <span className={`tabular-nums ${dark ? "text-white" : "text-slate-900"}`}>{v}</span>
            </div>
            <div className="mt-0.5 flex justify-between text-[11px]">
              <span className="text-slate-400">{s}</span>
              <span className={b === "Active" ? "text-emerald-500 font-semibold" : "text-slate-400 font-semibold"}>{b}</span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function Reports({ dark }) {
  const bars = [42, 58, 51, 70, 64, 88];
  const months = ["May", "Jun", "Jul", "Aug", "Sep", "Oct"];
  return (
    <div className="h-full flex flex-col">
      <motion.div {...fadeUp(0)} className="flex items-baseline justify-between">
        <p className={`text-sm font-medium ${dark ? "text-white" : "text-slate-900"}`}>Revenue · last 6 months</p>
        <span className="text-xs font-semibold text-emerald-500">+18%</span>
      </motion.div>
      <div className="mt-4 flex-1 flex items-end gap-3">
        {bars.map((h, i) => (
          <div key={i} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5">
            <motion.span className={`w-full rounded-t-lg ${i === 5 ? "bg-indigo-500" : dark ? "bg-indigo-400/30" : "bg-indigo-100"}`} initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ duration: 0.8, delay: 0.15 + i * 0.07, ease: EASE }} />
            <span className="text-[10px] text-slate-400">{months[i]}</span>
          </div>
        ))}
      </div>
      <motion.div {...fadeUp(3, 0.4)} className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ["CGST", "₹21,420"],
          ["SGST", "₹21,420"],
          ["IGST", "₹8,100"],
        ].map(([l, v]) => (
          <div key={l} className={`rounded-lg py-2 ${dark ? "bg-white/5" : "bg-slate-50"}`}>
            <p className="text-[10px] text-slate-400">{l}</p>
            <p className={`text-sm font-semibold ${dark ? "text-white" : "text-slate-900"}`}>{v}</p>
          </div>
        ))}
      </motion.div>
      <motion.p {...fadeUp(4, 0.4)} className="mt-3 text-[11px] text-slate-400 flex items-center gap-1.5">
        <Upload className="w-3 h-3" /> 12 receipts uploaded this month
      </motion.p>
    </div>
  );
}

function Ai({ dark }) {
  return (
    <div className="h-full flex flex-col gap-3">
      <motion.div {...fadeUp(0)} className="self-end max-w-[75%] rounded-2xl rounded-br-md bg-pink-500 text-white px-4 py-2.5 text-sm">
        Which products are running low?
      </motion.div>
      <motion.div {...fadeUp(1, 0.4)} className={`max-w-[85%] rounded-2xl rounded-bl-md px-4 py-3 text-sm ${dark ? "bg-white/5 text-slate-200" : "bg-slate-50 text-slate-700"}`}>
        <p className="flex items-center gap-1.5 text-xs font-semibold text-pink-500">
          <Sparkles className="w-3.5 h-3.5" /> Assistant
        </p>
        <p className="mt-1.5">2 products need restocking this week:</p>
        {[
          ["Copper wire 1.5mm", "18 m left"],
          ["MCB 16A", "6 left"],
        ].map(([a, b], i) => (
          <motion.p key={a} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.8 + i * 0.15 }} className="mt-1.5 flex justify-between gap-6">
            <span>{a}</span>
            <span className="text-red-500 font-medium">{b}</span>
          </motion.p>
        ))}
      </motion.div>
      <motion.div {...fadeUp(2, 0.9)} className="self-end max-w-[75%] rounded-2xl rounded-br-md bg-pink-500 text-white px-4 py-2.5 text-sm">
        Is 33AABCK1234F1Z5 valid?
      </motion.div>
      <motion.div {...fadeUp(3, 1.1)} className={`max-w-[85%] rounded-2xl rounded-bl-md px-4 py-2.5 text-sm flex items-center gap-2 ${dark ? "bg-white/5 text-slate-200" : "bg-slate-50 text-slate-700"}`}>
        <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Valid · Kaveri Textiles, Tamil Nadu
      </motion.div>
    </div>
  );
}

function Security({ dark }) {
  const rows = ["Signed in with Firebase Auth", "Business data isolated", "Auto logout when idle", "Payment links can be disabled"];
  return (
    <div className="h-full flex items-center gap-6">
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 16 }} className="relative shrink-0 w-28 h-28 rounded-[28px] bg-slate-900 flex items-center justify-center">
        <span className="absolute inset-0 rounded-[28px] bg-slate-500/30 animate-ping [animation-duration:2.4s]" />
        <ShieldCheck className="relative w-12 h-12 text-emerald-400" />
      </motion.div>
      <div className="flex-1 space-y-2.5">
        {rows.map((r, i) => (
          <motion.p key={r} {...fadeUp(i, 0.3)} className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm ${dark ? "bg-white/5 text-slate-200" : "bg-slate-50 text-slate-700"}`}>
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> {r}
          </motion.p>
        ))}
      </div>
    </div>
  );
}

const SCREENS = { invoicing: Invoicing, payments: Payments, customers: Customers, products: Products, automation: Automation, reports: Reports, ai: Ai, security: Security };

export function ModuleScreen({ id, dark = false }) {
  const S = SCREENS[id] || Invoicing;
  return <S dark={dark} />;
}
