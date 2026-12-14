/**
 *  - WhoFor: tabs with a sliding pill; switching flips a 3D card to show a
 *    sample invoice for that kind of business.
 *  - IntegrationsHub: payment and messaging tools on both sides, wired into
 *    Bill AI with flowing lines and travelling pulses.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Store, Briefcase, Factory, CheckCircle2, ArrowUpRight } from "lucide-react";
import { siRazorpay, siGooglepay, siPhonepe, siPaytm, siVisa, siMastercard, siGmail, siWhatsapp } from "simple-icons";
import { EASE, WRAP, Kicker, Heading, Lead, useSeen } from "./shared";
import { LOGO_ICON } from "../marketing";

/* ================================================================== */
/* Who it's for                                                        */
/* ================================================================== */
const KINDS = [
  {
    key: "shops",
    icon: Store,
    tab: "Shops & Wholesalers",
    title: "Run the counter, not the paperwork.",
    points: ["Bill walk-in and credit customers in seconds", "Low-stock alerts on fast movers", "See who owes you before month end"],
    doc: { no: "INV-2291", to: "Murugan Stores", rows: [["Basmati Rice 25kg × 10", "₹21,500"], ["Sunflower Oil 15L × 6", "₹13,800"]], tax: "GST 5%", taxAmt: "₹1,765", total: "₹37,065" },
  },
  {
    key: "services",
    icon: Briefcase,
    tab: "Agencies & Services",
    title: "Bill retainers on autopilot.",
    points: ["Recurring invoices emailed every month", "TDS deduction recorded per payment", "Payment links so clients pay on time"],
    doc: { no: "INV-0418", to: "Aurora Interiors", rows: [["Monthly retainer · Dec", "₹60,000"], ["Ad creatives (8)", "₹16,000"]], tax: "GST 18%", taxAmt: "₹13,680", total: "₹89,680" },
  },
  {
    key: "makers",
    icon: Factory,
    tab: "Manufacturers & Traders",
    title: "Keep pace with every dispatch.",
    points: ["Delivery challans with reference numbers", "HSN codes and IGST for other states", "Full financial year exports for audits"],
    doc: { no: "INV-1187", to: "Deccan Engineering (KA)", rows: [["MS Brackets HSN 7308 × 400", "₹4,80,000"], ["Packing & freight", "₹12,000"]], tax: "IGST 18%", taxAmt: "₹88,560", total: "₹5,80,560" },
  },
];

export function WhoFor() {
  const [i, setI] = useState(0);
  const k = KINDS[i];
  return (
    <section id="solutions" className="py-28">
      <div className={WRAP}>
        <div className="text-center max-w-2xl mx-auto">
          <Kicker>Who it&apos;s for</Kicker>
          <Heading center text="Made for the way *you bill." className="mt-3" />
        </div>

        <div className="mt-10 flex justify-center">
          <div className="relative inline-flex flex-wrap justify-center rounded-2xl bg-white border border-slate-200 p-1.5 shadow-sm" role="tablist">
            {KINDS.map((kind, idx) => (
              <button
                key={kind.key}
                type="button"
                role="tab"
                aria-selected={i === idx}
                onClick={() => setI(idx)}
                className="relative flex items-center gap-2 px-4 sm:px-5 h-11 rounded-xl text-sm font-medium cursor-pointer"
              >
                {i === idx && <motion.span layoutId="who-tab" className="absolute inset-0 rounded-xl bg-slate-900" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                <kind.icon className={`relative w-4 h-4 ${i === idx ? "text-blue-400" : "text-slate-500"}`} />
                <span className={`relative ${i === idx ? "text-white" : "text-slate-700"}`}>{kind.tab}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-14 grid lg:grid-cols-2 gap-12 items-center">
          <AnimatePresence mode="wait">
            <motion.div key={k.key} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ duration: 0.4, ease: EASE }}>
              <h3 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-slate-900">{k.title}</h3>
              <ul className="mt-6 space-y-3">
                {k.points.map((pt, n) => (
                  <motion.li key={pt} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + n * 0.08 }} className="flex items-start gap-3 text-slate-700">
                    <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                    {pt}
                  </motion.li>
                ))}
              </ul>
              <Link to="/solutions" className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:gap-2.5 transition-all">
                See solutions <ArrowUpRight className="w-4 h-4" />
              </Link>
            </motion.div>
          </AnimatePresence>

          <div className="[perspective:1400px] flex justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={k.key}
                initial={{ rotateY: -90, opacity: 0.4 }}
                animate={{ rotateY: 0, opacity: 1 }}
                exit={{ rotateY: 90, opacity: 0.4 }}
                transition={{ duration: 0.45, ease: [0.45, 0, 0.2, 1] }}
                className="w-[420px] max-w-full rounded-[26px] bg-white border border-slate-200 p-7 shadow-[0_40px_80px_-35px_rgba(15,23,42,0.4)]"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.18em] text-blue-600">TAX INVOICE</p>
                    <p className="mt-1 font-semibold text-slate-900">{k.doc.no}</p>
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                    <k.icon className="w-5 h-5" />
                  </span>
                </div>
                <p className="mt-5 text-xs text-slate-400">Bill to</p>
                <p className="font-medium text-slate-900">{k.doc.to}</p>
                <div className="mt-5 text-sm">
                  {k.doc.rows.map(([a, b]) => (
                    <div key={a} className="flex justify-between gap-4 py-2 border-b border-slate-100">
                      <span className="text-slate-700">{a}</span>
                      <span className="tabular-nums text-slate-900">{b}</span>
                    </div>
                  ))}
                  <div className="flex justify-between py-2 text-slate-500">
                    <span>{k.doc.tax}</span>
                    <span className="tabular-nums">{k.doc.taxAmt}</span>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-dashed border-slate-200 font-semibold text-slate-900 text-lg">
                    <span>Total</span>
                    <span className="tabular-nums">{k.doc.total}</span>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Integrations hub: tools on both sides wired into Bill AI with  */
/* flowing lines and pulses travelling toward the centre               */
/* ================================================================== */
const LEFT = [
  { icon: siRazorpay, name: "Razorpay", note: "Payment links & refunds" },
  { icon: siGooglepay, name: "Google Pay", note: "UPI payments" },
  { icon: siPhonepe, name: "PhonePe", note: "UPI payments" },
  { icon: siPaytm, name: "Paytm", note: "Wallet & UPI" },
];
const RIGHT = [
  { icon: siVisa, name: "Visa", note: "Card payments" },
  { icon: siMastercard, name: "Mastercard", note: "Card payments" },
  { icon: siGmail, name: "Gmail", note: "Invoices by email" },
  { icon: siWhatsapp, name: "WhatsApp", note: "Share bills & links" },
];
// Canvas is 1000 x 520; rows sit at these y values
const ROWS = [70, 196, 324, 450];
const CX = 500;
const CY = 260;
const leftPath = (y) => `M 250 ${y} C 380 ${y}, 380 ${CY}, ${CX - 90} ${CY}`;
const rightPath = (y) => `M 750 ${y} C 620 ${y}, 620 ${CY}, ${CX + 90} ${CY}`;

function HubCard({ item, side, i }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: side === "left" ? -40 : 40 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}
      whileHover={{ y: -4 }}
      className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg hover:border-blue-200 transition-shadow px-4 py-3"
    >
      <span className="w-11 h-11 shrink-0 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-6 h-6" role="img" aria-label={item.name}>
          <path d={item.icon.path} fill={`#${item.icon.hex}`} />
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-slate-900 text-sm">{item.name}</span>
        <span className="block text-xs text-slate-500 truncate">{item.note}</span>
      </span>
    </motion.div>
  );
}

export function IntegrationsHub() {
  const [ref, seen] = useSeen(0.3);
  return (
    <section className="py-28 overflow-hidden">
      <style>{"@keyframes kd-flow{to{stroke-dashoffset:-24}}"}</style>
      <div className={WRAP}>
        <div className="text-center max-w-2xl mx-auto">
          <Kicker>Integrations</Kicker>
          <Heading center text="Plugged into how India *pays." className="mt-3" />
          <Lead className="mt-5">Collect through UPI apps and cards with Razorpay, and send every invoice over Gmail or WhatsApp.</Lead>
        </div>

        {/* desktop canvas */}
        <div ref={ref} className="relative mt-16 mx-auto max-w-[1000px] aspect-[1000/520] max-lg:hidden">
          <svg viewBox="0 0 1000 520" className="absolute inset-0 w-full h-full" aria-hidden="true">
            {ROWS.map((y, i) => (
              <g key={i}>
                {[leftPath(y), rightPath(y)].map((d, k) => (
                  <g key={k}>
                    <motion.path d={d} fill="none" stroke="#cbd5e1" strokeWidth="2" initial={{ pathLength: 0 }} animate={seen ? { pathLength: 1 } : {}} transition={{ duration: 0.9, delay: 0.3 + i * 0.1 }} />
                    {seen && (
                      <path d={d} fill="none" stroke="#2563eb" strokeWidth="2" strokeDasharray="4 8" strokeLinecap="round" style={{ animation: `kd-flow ${1.1 + i * 0.15}s linear infinite` }} opacity="0.55" />
                    )}
                    {seen && (
                      <circle r="5" fill="#2563eb">
                        <animateMotion dur={`${2.4 + ((i + k) % 3) * 0.5}s`} repeatCount="indefinite" path={d} begin={`${(i * 0.4 + k * 0.7).toFixed(1)}s`} />
                      </circle>
                    )}
                  </g>
                ))}
              </g>
            ))}
          </svg>

          {LEFT.map((item, i) => (
            <div key={item.name} className="absolute w-[25%]" style={{ left: 0, top: `${(ROWS[i] / 520) * 100}%`, transform: "translateY(-50%)" }}>
              <HubCard item={item} side="left" i={i} />
            </div>
          ))}
          {RIGHT.map((item, i) => (
            <div key={item.name} className="absolute w-[25%]" style={{ right: 0, top: `${(ROWS[i] / 520) * 100}%`, transform: "translateY(-50%)" }}>
              <HubCard item={item} side="right" i={i} />
            </div>
          ))}

          {/* centre */}
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={seen ? { scale: 1, opacity: 1 } : {}}
            transition={{ type: "spring", stiffness: 200, damping: 18, delay: 0.2 }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[18%] aspect-square"
          >
            <span className="absolute inset-0 rounded-[32px] bg-blue-500/30 animate-ping [animation-duration:2.4s]" />
            <div className="relative w-full h-full rounded-[32px] bg-slate-900 shadow-[0_30px_60px_-20px_rgba(37,99,235,0.7)] flex flex-col items-center justify-center gap-2">
              <img src={LOGO_ICON} alt="Bill AI" className="w-[42%] h-auto object-contain" />
              <span className="text-[11px] font-semibold text-white tracking-wide">Bill AI</span>
            </div>
          </motion.div>
        </div>

        {/* phones and tablets */}
        <div className="lg:hidden mt-12 grid sm:grid-cols-2 gap-3">
          {[...LEFT, ...RIGHT].map((item, i) => (
            <HubCard key={item.name} item={item} side={i % 2 ? "right" : "left"} i={i % 4} />
          ))}
        </div>
      </div>
    </section>
  );
}
