/**
 * Home hero: split layout. Left: headline, lead, actions and trust points.
 * Right: a fixed-size scene where a phone scans the QR on an invoice, pays
 * by UPI and a PAID stamp lands, then the loop starts again. Everything is
 * absolutely positioned inside fixed boxes, so the layout never shifts.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Check, CheckCircle2, ScanLine, Loader2, Lock } from "lucide-react";
import { EASE } from "./shared";

const rise = (ready, delay) => ({
  initial: { opacity: 0, y: 24, filter: "blur(6px)" },
  animate: ready ? { opacity: 1, y: 0, filter: "blur(0px)" } : {},
  transition: { duration: 0.8, delay, ease: EASE },
});

// idle -> scan -> paying -> paid, then repeat
const PHASES = [
  ["idle", 1600],
  ["scan", 2200],
  ["paying", 1600],
  ["paid", 3400],
];

function usePhase(play) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!play) return undefined;
    const t = setTimeout(() => setI((n) => (n + 1) % PHASES.length), PHASES[i][1]);
    return () => clearTimeout(t);
  }, [play, i]);
  return PHASES[i][0];
}

// Deterministic QR-looking pattern (decorative)
const QR = Array.from({ length: 21 * 21 }, (_, k) => {
  const x = k % 21;
  const y = Math.floor(k / 21);
  const finder = (cx, cy) => x >= cx && x < cx + 7 && y >= cy && y < cy + 7;
  if (finder(0, 0) || finder(14, 0) || finder(0, 14)) {
    const lx = x % 14 === x ? x : x - 14;
    const ly = y % 14 === y ? y : y - 14;
    const edge = lx === 0 || lx === 6 || ly === 0 || ly === 6;
    const core = lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4;
    return edge || core;
  }
  return ((x * 7 + y * 13 + x * y) % 5) < 2;
});

function QrCode() {
  return (
    <svg viewBox="0 0 21 21" className="w-full h-full" shapeRendering="crispEdges" aria-hidden="true">
      {QR.map((on, k) => (on ? <rect key={k} x={k % 21} y={Math.floor(k / 21)} width="1" height="1" fill="#0f172a" /> : null))}
    </svg>
  );
}

function InvoiceCard({ phase }) {
  const paid = phase === "paid";
  return (
    <div className="relative w-[340px] h-[430px] rounded-[26px] bg-white border border-slate-200 p-6 shadow-[0_40px_80px_-35px_rgba(15,23,42,0.45)]">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-blue-600">TAX INVOICE</p>
          <p className="mt-1 text-lg font-semibold text-slate-900">INV-0142</p>
        </div>
        <span className="w-[86px] h-6 relative">
          <AnimatePresence initial={false}>
            <motion.span
              key={paid ? "p" : "d"}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={`absolute inset-0 rounded-full text-xs font-semibold inline-flex items-center justify-center ${paid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
            >
              {paid ? "Paid" : "Due in 7 days"}
            </motion.span>
          </AnimatePresence>
        </span>
      </div>
      <p className="mt-4 text-xs text-slate-400">Bill to</p>
      <p className="text-sm font-medium text-slate-900">Sri Lakshmi Traders</p>
      <p className="text-[11px] text-slate-400">GSTIN 33ABCDE1234F1Z5</p>
      <div className="mt-4 space-y-2 text-sm">
        {[
          ["MS Steel Brackets × 40", "₹48,000"],
          ["Installation", "₹22,000"],
          ["Annual maintenance", "₹30,000"],
          ["CGST 9% + SGST 9%", "₹18,000"],
        ].map(([a, b]) => (
          <div key={a} className="flex justify-between">
            <span className="text-slate-500">{a}</span>
            <span className="tabular-nums text-slate-900">{b}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 pt-4 border-t border-dashed border-slate-200 flex items-end justify-between">
        <div>
          <p className="text-xs text-slate-500">Total</p>
          <p className="text-2xl font-semibold tracking-tight text-slate-900">₹1,18,000</p>
          <p className="mt-1 text-[11px] text-slate-400">Scan to pay with any UPI app</p>
        </div>
        <div className="relative w-[84px] h-[84px] rounded-xl border border-slate-200 p-1.5 overflow-hidden">
          <QrCode />
          {phase === "scan" && (
            <motion.span
              className="absolute inset-x-0 h-[3px] bg-blue-500 shadow-[0_0_12px_4px_rgba(59,130,246,0.6)]"
              initial={{ top: "0%" }}
              animate={{ top: ["0%", "96%", "0%"] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
        </div>
      </div>

      {/* PAID stamp */}
      <AnimatePresence>
        {paid && (
          <motion.div
            initial={{ opacity: 0, scale: 2.4, rotate: -30 }}
            animate={{ opacity: 1, scale: 1, rotate: -14 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 18 }}
            className="absolute left-[78px] top-[150px] rounded-xl border-[5px] border-emerald-500 px-5 py-1.5 text-4xl font-black tracking-[0.18em] text-emerald-500 bg-white/70"
          >
            PAID
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Phone({ phase }) {
  return (
    <div className="relative w-[210px] h-[420px] rounded-[38px] bg-slate-900 p-2.5 shadow-[0_50px_90px_-30px_rgba(15,23,42,0.7)]">
      <div className="absolute left-1/2 -translate-x-1/2 top-4 w-16 h-4 rounded-full bg-black z-10" />
      <div className="relative w-full h-full rounded-[30px] bg-white overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          {phase === "idle" || phase === "scan" ? (
            <motion.div key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center text-white">
              <div className="relative w-32 h-32">
                {["left-0 top-0 border-l-4 border-t-4 rounded-tl-xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-xl"].map((c) => (
                  <span key={c} className={`absolute w-8 h-8 border-blue-400 ${c}`} />
                ))}
                <motion.span
                  className="absolute inset-x-2 h-[2px] bg-blue-400"
                  animate={phase === "scan" ? { top: ["10%", "90%", "10%"] } : { top: "50%" }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>
              <p className="mt-6 text-sm font-medium flex items-center gap-1.5">
                <ScanLine className="w-4 h-4 text-blue-400" /> {phase === "scan" ? "Scanning…" : "Scan & pay"}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Point at the invoice QR</p>
            </motion.div>
          ) : phase === "paying" ? (
            <motion.div key="paying" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
              <p className="text-xs text-slate-500">Paying Sri Lakshmi Traders</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">₹1,18,000</p>
              <Loader2 className="mt-6 w-8 h-8 text-blue-600 animate-spin" />
              <p className="mt-4 text-[11px] text-slate-400 flex items-center gap-1">
                <Lock className="w-3 h-3" /> UPI · secured by Razorpay
              </p>
            </motion.div>
          ) : (
            <motion.div key="paid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-emerald-500 flex flex-col items-center justify-center text-white text-center px-5">
              <svg viewBox="0 0 80 80" className="w-20 h-20" aria-hidden="true">
                <motion.circle cx="40" cy="40" r="34" fill="none" stroke="#fff" strokeWidth="4" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5 }} />
                <motion.path d="M26 41 L36 51 L55 31" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.4 }} />
              </svg>
              <p className="mt-4 text-lg font-semibold">Payment successful</p>
              <p className="text-sm text-emerald-100">₹1,18,000 · INV-0142</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function PayScene({ ready }) {
  const phase = usePhase(ready);
  return (
    <div className="relative w-[540px] h-[520px] origin-top max-sm:scale-[0.62] max-lg:scale-90 max-sm:-mb-[190px] max-lg:-mb-[50px]">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[460px] h-[460px] rounded-full bg-blue-400/20 blur-[90px]" />
      <motion.div className="absolute left-0 top-6" animate={{ rotate: -3 }} initial={false}>
        <InvoiceCard phase={phase} />
      </motion.div>
      <motion.div className="absolute right-0 bottom-0" animate={{ y: phase === "scan" ? -10 : 0, rotate: phase === "scan" ? -4 : 4 }} transition={{ duration: 0.8, ease: EASE }}>
        <Phone phase={phase} />
      </motion.div>
      {/* received toast: fixed slot above the scene */}
      <div className="absolute right-0 top-[36px] h-12 w-[200px] z-10">
        <AnimatePresence>
          {phase === "paid" && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="absolute inset-0 rounded-2xl bg-slate-900 text-white flex items-center gap-3 px-4 shadow-xl"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span className="text-sm">
                <span className="font-semibold">₹1,18,000</span> received
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function Hero({ ready }) {
  return (
    <section id="top" className="relative pt-32 lg:pt-36 pb-16 overflow-hidden bg-white">
      <div className="absolute -right-40 -top-40 w-[700px] h-[700px] rounded-full bg-blue-100/70 blur-[120px] pointer-events-none" />
      <div className="relative w-full max-w-[1320px] mx-auto px-5 sm:px-8 grid lg:grid-cols-[1.05fr_1fr] gap-12 lg:gap-8 items-center">
        <div>
          <motion.p {...rise(ready, 0)} className="inline-flex items-center gap-2 rounded-full bg-blue-50 text-blue-700 px-3.5 py-1.5 text-xs font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" /> GST billing for Indian businesses
          </motion.p>
          <motion.h1 {...rise(ready, 0.1)} className="mt-6 text-[clamp(2.6rem,5.4vw,5.2rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-slate-900">
            Send the invoice.
            <br />
            <span className="text-blue-600">Get paid by scan.</span>
          </motion.h1>
          <motion.p {...rise(ready, 0.25)} className="mt-6 max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
            Every Bill AI invoice carries GST worked out and a UPI QR. Your client scans, pays, and the invoice marks itself paid.
          </motion.p>
          <motion.div {...rise(ready, 0.4)} className="mt-9 flex flex-col sm:flex-row gap-3">
            <Link
              to="/signin"
              className="group inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-blue-600 text-white font-medium shadow-[0_10px_30px_-10px_rgba(37,99,235,0.8)] hover:bg-blue-500 transition-colors"
            >
              Try the live demo <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link to="/features" className="inline-flex items-center justify-center px-7 py-3.5 rounded-xl font-medium bg-white border border-slate-300 text-slate-800 hover:border-slate-900 transition-colors">
              See features
            </Link>
          </motion.div>
          <motion.ul {...rise(ready, 0.55)} className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
            {["Free plan, no card", "GST-ready invoices", "UPI, cards & net banking"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Check className="w-3 h-3" strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </motion.ul>
        </div>

        <motion.div initial={{ opacity: 0, y: 40 }} animate={ready ? { opacity: 1, y: 0 } : {}} transition={{ duration: 1, delay: 0.3, ease: EASE }} className="flex justify-center lg:justify-end">
          <PayScene ready={ready} />
        </motion.div>
      </div>
    </section>
  );
}
