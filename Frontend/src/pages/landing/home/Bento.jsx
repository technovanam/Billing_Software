/**
 * Modules bento grid: tiles of different sizes rise in one after another.
 * Each tile has its own small looping animation, and a soft spotlight
 * follows the mouse across the tile.
 */
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight, Receipt, Truck, Repeat, Users, Package, Wallet, Coins, Archive, Bot, BarChart3 } from "lucide-react";
import { EASE, WRAP, Kicker, Heading, Lead } from "./shared";

const loop = (duration, extra = {}) => ({ duration, repeat: Infinity, ease: "easeInOut", ...extra });

/* ---- mini animations ------------------------------------------------ */
const InvoiceArt = () => (
  <div className="w-full max-w-[300px] rounded-2xl bg-white border border-slate-200 shadow-sm p-4">
    <div className="flex justify-between text-[11px]">
      <span className="font-semibold text-slate-900">INV-0142</span>
      <span className="text-blue-600">GST 18%</span>
    </div>
    {[85, 70, 60].map((w, i) => (
      <motion.div key={i} className="mt-3 h-2 rounded-full bg-slate-200" initial={{ width: "0%" }} animate={{ width: [`0%`, `${w}%`, `${w}%`, "0%"] }} transition={loop(4, { delay: i * 0.25, times: [0, 0.3, 0.85, 1] })} />
    ))}
    <div className="mt-4 flex justify-between items-center">
      <span className="text-[11px] text-slate-400">Total</span>
      <motion.span className="h-6 rounded-md bg-blue-600" animate={{ width: [0, 76, 76, 0] }} transition={loop(4, { delay: 0.8, times: [0, 0.3, 0.85, 1] })} />
    </div>
  </div>
);

const ChallanArt = () => (
  <div className="relative w-full h-16">
    <div className="absolute left-0 right-0 top-1/2 border-t-2 border-dashed border-slate-300" />
    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-slate-400" />
    <span className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-blue-600" />
    <motion.div className="absolute top-1/2 -translate-y-[85%]" animate={{ left: ["0%", "88%"] }} transition={loop(3.5, { repeatType: "loop" })}>
      <Truck className="w-8 h-8 text-blue-600" />
    </motion.div>
  </div>
);

const RecurringArt = () => (
  <div className="grid grid-cols-7 gap-1">
    {[...Array(21)].map((_, i) => (
      <motion.span
        key={i}
        className="aspect-square rounded-[4px] bg-slate-100"
        animate={i % 7 === 2 ? { backgroundColor: ["#f1f5f9", "#2563eb", "#f1f5f9"] } : {}}
        transition={loop(2.4, { delay: Math.floor(i / 7) * 0.8 })}
      />
    ))}
  </div>
);

const ClientsArt = () => (
  <div className="flex -space-x-3">
    {["SL", "KT", "AE", "RM"].map((t, i) => (
      <motion.span
        key={t}
        animate={{ y: [0, -8, 0] }}
        transition={loop(2, { delay: i * 0.2 })}
        className={`w-11 h-11 rounded-full ring-4 ring-white flex items-center justify-center text-xs font-semibold ${["bg-blue-600 text-white", "bg-slate-900 text-white", "bg-blue-100 text-blue-700", "bg-amber-100 text-amber-700"][i]}`}
      >
        {t}
      </motion.span>
    ))}
  </div>
);

const ProductsArt = () => (
  <div className="relative w-28 h-16 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center gap-[3px] px-3">
    {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2].map((w, i) => (
      <span key={i} className="h-10 bg-slate-800" style={{ width: w * 2 }} />
    ))}
    <motion.span className="absolute left-0 right-0 h-[2px] bg-red-500 shadow-[0_0_8px_#ef4444]" animate={{ top: ["15%", "85%", "15%"] }} transition={loop(2.2)} />
  </div>
);

const PaymentsArt = () => (
  <div className="relative w-full h-20 flex items-center">
    <div className="w-full flex items-center justify-between">
      <span className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm">Client</span>
      <span className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-medium text-white shadow-sm">Your account</span>
    </div>
    <motion.span
      className="absolute top-1/2 -translate-y-1/2 rounded-full bg-emerald-500 text-white text-[11px] font-semibold px-2.5 py-1"
      animate={{ left: ["14%", "52%"], opacity: [0, 1, 1, 0] }}
      transition={loop(2.6, { repeatType: "loop", times: [0, 0.15, 0.8, 1] })}
    >
      ₹18,200
    </motion.span>
  </div>
);

const ExpensesArt = () => (
  <motion.svg viewBox="0 0 42 42" className="w-20 h-20 -rotate-90" animate={{ rotate: [-90, 270] }} transition={{ duration: 14, repeat: Infinity, ease: "linear" }}>
    <circle cx="21" cy="21" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="6" />
    <circle cx="21" cy="21" r="15.9" fill="none" stroke="#2563eb" strokeWidth="6" strokeDasharray="45 55" />
    <circle cx="21" cy="21" r="15.9" fill="none" stroke="#0f172a" strokeWidth="6" strokeDasharray="25 75" strokeDashoffset="-45" />
    <circle cx="21" cy="21" r="15.9" fill="none" stroke="#93c5fd" strokeWidth="6" strokeDasharray="18 82" strokeDashoffset="-70" />
  </motion.svg>
);

const ArchiveArt = () => (
  <div className="flex items-end gap-2">
    {["FY 23-24", "FY 24-25", "FY 25-26", "FY 26-27"].map((y, i) => (
      <motion.div
        key={y}
        animate={{ y: i === 3 ? [0, -12, 0] : 0 }}
        transition={loop(2.4)}
        className={`w-16 rounded-t-lg px-2 pt-2 pb-5 text-[10px] font-semibold ${i === 3 ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"}`}
      >
        {y}
      </motion.div>
    ))}
  </div>
);

const AiArt = () => (
  <div className="w-full space-y-2 text-[11px]">
    <p className="ml-auto w-max rounded-lg rounded-br-sm bg-blue-600 text-white px-2.5 py-1">Top product?</p>
    <div className="w-max rounded-lg rounded-bl-sm bg-slate-100 px-2.5 py-1.5 flex gap-1">
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="w-1.5 h-1.5 rounded-full bg-slate-400" animate={{ y: [0, -4, 0] }} transition={loop(0.9, { delay: i * 0.15 })} />
      ))}
    </div>
  </div>
);

const ReportsArt = () => (
  <div className="flex items-end gap-1.5 h-16">
    {[40, 70, 55, 85, 65, 95].map((h, i) => (
      <motion.span key={i} className={`w-4 rounded-t ${i === 5 ? "bg-blue-600" : "bg-slate-300"}`} animate={{ height: [`${h * 0.3}%`, `${h}%`, `${h * 0.3}%`] }} transition={loop(2.6, { delay: i * 0.12 })} />
    ))}
  </div>
);

/* ---- tiles ---------------------------------------------------------- */
const TILES = [
  { icon: Receipt, title: "Invoices", text: "GST bills with HSN codes, drafts, round-off, TDS and the amount in words.", art: InvoiceArt, cls: "lg:col-span-2 lg:row-span-2", big: true },
  { icon: Wallet, title: "Payments", text: "Full or partial payments, Razorpay links and refunds.", art: PaymentsArt, cls: "lg:col-span-2" },
  { icon: Repeat, title: "Recurring", text: "Auto-created and emailed on schedule.", art: RecurringArt, cls: "" },
  { icon: Users, title: "Clients", text: "GSTIN, contacts and totals per client.", art: ClientsArt, cls: "" },
  { icon: Truck, title: "Delivery Challans", text: "Reference numbers, items and a print-ready layout.", art: ChallanArt, cls: "lg:col-span-2" },
  { icon: Package, title: "Products", text: "HSN, GST rates and stock alerts.", art: ProductsArt, cls: "" },
  { icon: Coins, title: "Expenses", text: "Categories and receipt uploads.", art: ExpensesArt, cls: "" },
  { icon: Archive, title: "FY Archives", text: "Every past financial year with yearly totals.", art: ArchiveArt, cls: "lg:col-span-2" },
  { icon: Bot, title: "AI Assistant", text: "Ask your data anything.", art: AiArt, cls: "" },
  { icon: BarChart3, title: "Reports", text: "Revenue and GST splits.", art: ReportsArt, cls: "" },
];

function Tile({ tile, i }) {
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  const Art = tile.art;
  return (
    <motion.article
      initial={{ opacity: 0, y: 40, scale: 0.94 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.7, delay: (i % 4) * 0.08, ease: EASE }}
      whileHover={{ y: -6 }}
      onMouseMove={onMove}
      className={`group relative overflow-hidden rounded-[26px] border border-slate-200 bg-slate-50 p-6 flex flex-col ${tile.cls} ${tile.big ? "min-h-[340px]" : "min-h-[240px]"}`}
    >
      <span
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: "radial-gradient(260px circle at var(--mx) var(--my), rgba(37,99,235,0.14), transparent 70%)" }}
      />
      <div className="relative flex items-center justify-between">
        <span className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-blue-600">
          <tile.icon className="w-5 h-5" />
        </span>
        <ArrowUpRight className="w-5 h-5 text-slate-400 transition-all duration-300 group-hover:text-blue-600 group-hover:rotate-45" />
      </div>
      <div className="relative flex-1 flex items-center justify-center py-6">
        <Art />
      </div>
      <div className="relative">
        <h3 className={`${tile.big ? "text-2xl" : "text-lg"} font-semibold tracking-tight text-slate-900`}>{tile.title}</h3>
        <p className="mt-1 text-sm text-slate-600 leading-relaxed">{tile.text}</p>
      </div>
    </motion.article>
  );
}

export function ModulesBento() {
  return (
    <section id="modules" className="py-28 bg-white">
      <div className={WRAP}>
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <Kicker>Modules</Kicker>
            <Heading text="Everything your back office *needs." className="mt-3" />
          </div>
          <div className="max-w-md">
            <Lead>Every workspace shares the same clients, products and payments, so nothing is typed twice.</Lead>
            <Link to="/features" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:gap-2.5 transition-all">
              Explore all features <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TILES.map((t, i) => (
            <Tile key={t.title} tile={t} i={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
