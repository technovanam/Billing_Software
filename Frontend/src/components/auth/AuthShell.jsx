/**
 * The frame around the sign-in and sign-up forms ("Tiles" design): a wall of
 * tiles beside the form keeps flipping in waves between icons and numbers.
 * `nav` is the form's top bar (switch link); `children` the form itself.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, IndianRupee, Percent, Users, Package, RefreshCcw, BarChart3, Sparkles, Truck, Wallet, CheckCircle2, ShieldCheck, Receipt, Bell } from "lucide-react";

const EASE = [0.76, 0, 0.24, 1];
const EASE_OUT = [0.22, 1, 0.36, 1];

const COPY = {
  signin: { title: ["Welcome back.", "Your books are waiting."], sub: "Invoices, payments and reports, right where you left them." },
  signup: { title: ["Billing, set up", "for you."], sub: "Tell us about your business. We create your account with sample data so you can start the same day." },
};

function Wordmark({ light = false }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5">
      <img src="/Icon@4x-8.png" alt="" className="h-9 w-auto object-contain" />
      <span className={`text-lg font-semibold tracking-tight ${light ? "text-white" : "text-slate-900"}`}>Bill AI</span>
    </Link>
  );
}

function FormColumn({ nav, children, className = "" }) {
  return (
    <div className={`w-full min-h-screen lg:h-screen lg:overflow-y-auto flex flex-col px-6 sm:px-10 lg:px-14 py-6 ${className}`} data-lenis-prevent>
      <div className="flex items-center justify-between gap-4 pb-4">
        <span className="lg:invisible">
          <Wordmark />
        </span>
        <div className="text-sm">{nav}</div>
      </div>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.5, ease: EASE_OUT }} className="w-full my-auto py-8 flex justify-center">
        {children}
      </motion.div>
    </div>
  );
}

function Headline({ mode, light = false, delay = 0.6 }) {
  const c = COPY[mode];
  return (
    <div>
      {c.title.map((line, i) => (
        <div key={line} className="overflow-hidden pb-[0.06em]">
          <motion.h2 initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1, delay: delay + i * 0.1, ease: EASE_OUT }} className={`text-[clamp(2.2rem,3.4vw,3.6rem)] font-semibold leading-[1.02] tracking-[-0.045em] ${i ? (light ? "text-white/60" : "text-blue-600") : light ? "text-white" : "text-slate-900"}`}>
            {line}
          </motion.h2>
        </div>
      ))}
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay + 0.4 }} className={`mt-5 max-w-md text-lg ${light ? "text-white/70" : "text-slate-600"}`}>
        {c.sub}
      </motion.p>
    </div>
  );
}

/* ─── Tiles ──────────────────────────────────────────────────────────── */

const FACES = [
  [FileText, "Invoices", "1,284"],
  [IndianRupee, "Collected", "₹8.4L"],
  [Percent, "GST filed", "12/12"],
  [Users, "Clients", "318"],
  [Package, "Products", "1,050"],
  [RefreshCcw, "Recurring", "46"],
  [BarChart3, "Growth", "+24%"],
  [Truck, "Challans", "212"],
  [Wallet, "Expenses", "₹1.2L"],
  [Sparkles, "AI answers", "Live"],
  [Receipt, "Paid today", "19"],
  [Bell, "Reminders", "Auto"],
];
const TONES = ["bg-blue-600 text-white", "bg-white text-slate-900", "bg-slate-900 text-white", "bg-sky-100 text-blue-900", "bg-white text-slate-900", "bg-blue-100 text-blue-900"];

// Each tile rolls between its icon and its number like an odometer: a flat
// slide, no 3D, so nothing skews mid-turn. Rows share the panel height left
// under the headline, so the wall never spills out of the panel.
function Tile({ face, i, wave }) {
  const [Icon, label, value] = face;
  const col = i % 4;
  const row = Math.floor(i / 4);
  // diagonal bands take turns
  const showValue = Math.floor((wave + row + col) / 3) % 2 === 1;
  const tone = TONES[(i * 5) % TONES.length];
  return (
    <motion.div
      initial={{ opacity: 0, y: 40, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, delay: 0.25 + (row + col) * 0.07, ease: EASE_OUT }}
      className={`relative min-h-0 overflow-hidden rounded-[22px] ${tone} [@media(max-height:760px)]:[&:nth-child(n+9)]:hidden`}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div
          key={showValue ? "v" : "i"}
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-100%", opacity: 0 }}
          transition={{ duration: 0.7, delay: (row + col) * 0.06, ease: EASE }}
          className={`absolute inset-0 flex p-4 ${showValue ? "flex-col justify-end" : "items-center justify-center"}`}
        >
          {showValue ? (
            <>
              <span className="text-[clamp(1.1rem,1.7vw,1.6rem)] font-semibold leading-none tracking-tight tabular-nums">{value}</span>
              <span className="mt-1 text-xs opacity-70">{label}</span>
            </>
          ) : (
            <Icon className="h-[clamp(1.5rem,2.4vw,2.25rem)] w-[clamp(1.5rem,2.4vw,2.25rem)]" strokeWidth={1.6} />
          )}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}

function Tiles({ mode, nav, children }) {
  const [wave, setWave] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const t = setInterval(() => setWave((w) => w + 1), 1800);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white">
      <div className="hidden lg:flex lg:w-[52%] sticky top-0 h-screen p-3">
        <div className="relative w-full rounded-[32px] bg-slate-100 overflow-hidden p-10 xl:p-12 flex flex-col">
          <Wordmark />
          <div className="mt-8 shrink-0">
            <Headline mode={mode} delay={0.2} />
          </div>
          <div className="mt-10 flex-1 min-h-0 flex flex-col justify-end">
            <div className="h-full max-h-[460px] w-full max-w-[600px] grid grid-cols-4 auto-rows-fr gap-3">
              {FACES.map((f, i) => (
                <Tile key={f[1]} face={f} i={i} wave={wave} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <FormColumn nav={nav} className="lg:w-[48%]">
        {children}
      </FormColumn>
    </div>
  );
}

export default function AuthShell({ mode = "signin", nav, children }) {
  return (
    <Tiles mode={mode} nav={nav}>
      {children}
    </Tiles>
  );
}
