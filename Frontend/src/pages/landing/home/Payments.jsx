/**
 *  - GetPaid: pinned while you scroll through four steps; a phone shows the
 *    payment link arriving on WhatsApp, the UPI choice, a drawn tick, and a
 *    dashboard card whose "Received" total ticks up.
 *  - Numbers: odometer digits roll into place when scrolled into view.
 */
import { useRef, useState } from "react";
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from "framer-motion";
import { ArrowDownLeft, ShieldCheck } from "lucide-react";
import { siGooglepay, siPhonepe, siPaytm } from "simple-icons";
import { EASE, WRAP, Kicker, Counter, Odometer, useSeen, span } from "./shared";

const STEPS = [
  { title: "Link sent on WhatsApp", text: "Share a secure payment link straight from the invoice, by WhatsApp or email." },
  { title: "Client picks UPI or card", text: "Razorpay checkout opens with GPay, PhonePe, Paytm, cards and net banking." },
  { title: "Payment confirmed", text: "The client sees a receipt instantly. No screenshots, no follow-up calls." },
  { title: "Your books update", text: "The invoice is marked paid and your received total moves up by itself." },
];

const Brand = ({ icon }) => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
    <path d={icon.path} fill={`#${icon.hex}`} />
  </svg>
);

function PhoneScreen({ step }) {
  if (step === 0) {
    return (
      <div className="h-full bg-[#efeae2] flex flex-col">
        <div className="bg-[#075e54] text-white px-4 pt-8 pb-3 text-sm font-medium">Sri Lakshmi Traders</div>
        <div className="flex-1 p-3 space-y-2 text-[12px]">
          <motion.div initial={{ opacity: 0, x: 30, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: 0.2, ease: EASE }} className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-2.5 shadow-sm">
            <p>Hi! Invoice INV-0142 for ₹18,200 is ready.</p>
            <div className="mt-2 rounded-lg bg-white/70 border border-emerald-200 p-2">
              <p className="font-semibold text-slate-800">Pay ₹18,200</p>
              <p className="text-[10px] text-blue-600 truncate">pay.billai.in/inv-0142</p>
            </div>
            <p className="text-right text-[9px] text-slate-500 mt-1">10:42 ✓✓</p>
          </motion.div>
        </div>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className="h-full bg-white flex flex-col px-4 pt-8">
        <p className="text-[11px] text-slate-400">Paying Bill AI merchant</p>
        <p className="text-2xl font-semibold text-slate-900 mt-1">₹18,200</p>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">UPI</p>
        <div className="mt-2 space-y-2">
          {[siGooglepay, siPhonepe, siPaytm].map((ic, i) => (
            <motion.div
              key={ic.title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, borderColor: i === 0 ? "#2563eb" : "#e2e8f0" }}
              transition={{ delay: 0.1 + i * 0.1 }}
              className="flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm text-slate-800"
            >
              <Brand icon={ic} />
              {ic.title}
            </motion.div>
          ))}
        </div>
        <div className="mt-auto mb-6 h-11 rounded-xl bg-blue-600 text-white text-sm font-medium flex items-center justify-center">Pay now</div>
      </div>
    );
  }
  return (
    <div className="h-full bg-white flex flex-col items-center justify-center px-6 text-center">
      <svg viewBox="0 0 80 80" className="w-24 h-24">
        <motion.circle cx="40" cy="40" r="34" fill="none" stroke="#10b981" strokeWidth="5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }} />
        <motion.path d="M25 41 L36 52 L56 30" fill="none" stroke="#10b981" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.5 }} />
      </svg>
      <p className="mt-4 text-lg font-semibold text-slate-900">Payment successful</p>
      <p className="text-sm text-slate-500">₹18,200 · INV-0142</p>
      <p className="mt-6 flex items-center gap-1 text-[11px] text-slate-400">
        <ShieldCheck className="w-3.5 h-3.5" /> Secured by Razorpay
      </p>
    </div>
  );
}

export function GetPaid() {
  const ref = useRef(null);
  const [step, setStep] = useState(0);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(p, "change", (v) => setStep(Math.min(3, Math.floor(span(v, 0.08, 0.92) * 4))));
  const phoneStep = Math.min(step, 2);

  return (
    <section ref={ref} className="relative h-[420vh] bg-slate-50">
      <div className="sticky top-0 h-screen overflow-hidden">
        <div className={`${WRAP} h-full grid lg:grid-cols-[1fr_auto_1fr] gap-10 lg:gap-14 items-center pt-20 max-lg:pt-24 max-lg:grid-cols-1 max-lg:content-center`}>
          {/* steps */}
          <div className="max-lg:hidden">
            <Kicker>Get paid</Kicker>
            <h2 className="mt-3 text-[clamp(2rem,3.4vw,3.2rem)] font-semibold tracking-[-0.035em] leading-[1.05] text-slate-900">From link to paid in one tap.</h2>
            <ol className="mt-8 relative space-y-6">
              <span className="absolute left-[15px] top-2 bottom-2 w-[2px] bg-slate-200" />
              <motion.span className="absolute left-[15px] top-2 w-[2px] bg-blue-600 origin-top" animate={{ height: `${(step / 3) * 88}%` }} transition={{ duration: 0.4 }} />
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative flex gap-4">
                  <span
                    className={`relative z-10 shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold border-2 transition-colors duration-300 ${
                      i <= step ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-300 text-slate-400"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div className={`transition-opacity duration-300 ${i === step ? "opacity-100" : "opacity-40"}`}>
                    <p className="font-semibold text-slate-900">{s.title}</p>
                    <p className="text-sm text-slate-600 mt-0.5 max-w-xs">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* phone */}
          <div className="relative mx-auto">
            <p className="lg:hidden mb-4 text-center font-semibold text-slate-900">{STEPS[step].title}</p>
            <div className="relative w-[260px] h-[530px] max-lg:w-[220px] max-lg:h-[450px] rounded-[44px] bg-slate-900 p-3 shadow-[0_50px_90px_-30px_rgba(15,23,42,0.6)]">
              <div className="absolute left-1/2 -translate-x-1/2 top-4 w-20 h-5 rounded-full bg-black z-10" />
              <div className="relative h-full rounded-[34px] overflow-hidden bg-white">
                <AnimatePresence mode="wait">
                  <motion.div key={phoneStep} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: EASE }} className="absolute inset-0">
                    <PhoneScreen step={phoneStep} />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* dashboard card */}
          <div className="max-lg:hidden">
            <motion.div
              animate={step >= 3 ? { scale: [1, 1.05, 1], boxShadow: "0 30px 60px -25px rgba(37,99,235,0.55)" } : { scale: 1 }}
              transition={{ duration: 0.6 }}
              className="max-w-xs ml-auto rounded-3xl bg-white border border-slate-200 p-6 shadow-lg"
            >
              <p className="text-sm font-medium text-slate-500">Revenue [Received]</p>
              <p className="mt-2 text-3xl font-semibold text-slate-900">
                <Counter value={step >= 3 ? 503200 : 485000} format={(n) => `₹${Math.round(n).toLocaleString("en-IN")}`} />
              </p>
              <AnimatePresence>
                {step >= 3 && (
                  <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-1 text-xs font-medium">
                    <ArrowDownLeft className="w-3.5 h-3.5" /> +₹18,200 from Sri Lakshmi Traders
                  </motion.p>
                )}
              </AnimatePresence>
              <div className="mt-5 space-y-2 text-sm">
                {[
                  ["INV-0142", step >= 3 ? "Paid" : "Pending"],
                  ["INV-0141", "Paid"],
                  ["INV-0140", "Paid"],
                ].map(([n, s]) => (
                  <div key={n} className="flex justify-between items-center">
                    <span className="text-slate-600">{n}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium transition-colors duration-500 ${s === "Paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{s}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Numbers                                                             */
/* ================================================================== */
const NUMBERS = [
  { v: "500+", label: "Invoices generated", note: "Real bills sent with Bill AI" },
  { v: "100%", label: "GST compliant", note: "CGST, SGST and IGST from HSN codes" },
  { v: "60s", label: "To create an invoice", note: "Pick a client, add items, done" },
  { v: "₹0", label: "Setup cost", note: "Start free, upgrade when you grow" },
];

export function Numbers() {
  const [ref, seen] = useSeen(0.5);
  return (
    <section className="py-24 bg-white">
      <div className={WRAP}>
        <div ref={ref} className="grid grid-cols-2 lg:grid-cols-4 rounded-[28px] border border-slate-200 overflow-hidden">
          {NUMBERS.map((n, i) => (
            <div key={n.label} className={`p-7 sm:p-9 ${i % 2 ? "" : "max-lg:border-r"} ${i < 3 ? "lg:border-r" : ""} ${i < 2 ? "max-lg:border-b" : ""} border-slate-200`}>
              <Odometer value={n.v} play={seen} delay={i * 0.15} className="text-[clamp(2.4rem,4.5vw,4rem)] font-semibold tracking-[-0.04em] text-slate-900" />
              <p className="mt-4 font-semibold text-slate-900">{n.label}</p>
              <p className="mt-1 text-sm text-slate-500">{n.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
