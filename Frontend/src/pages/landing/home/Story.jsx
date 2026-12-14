/**
 * Two scroll stories:
 *  - MessyToSorted: scattered paper bills, notebook, chats and sheets fly
 *    together on scroll and collapse into one clean invoice.
 *  - InvoiceJourney: a pinned horizontal scroll; text panels slide sideways
 *    while one document changes from Quote to Report.
 */
import { useRef, useState } from "react";
import { motion, AnimatePresence, useScroll, useTransform, useSpring, useMotionValue, useMotionValueEvent } from "framer-motion";
import { CheckCircle2, Link2, FileText, Truck, BarChart3, FileSignature, Receipt } from "lucide-react";
import { EASE, Kicker, span, useIsMobile } from "./shared";

/* ================================================================== */
/* Messy to sorted                                                     */
/* ================================================================== */
const Paper = ({ children, className = "" }) => <div className={`rounded-lg bg-white border border-slate-200 shadow-xl p-4 text-[12px] text-slate-700 ${className}`}>{children}</div>;

const MESS = [
  {
    x: -36, y: -28, r: -14,
    el: (
      <Paper className="w-48 font-mono bg-amber-50">
        <p className="font-bold">CASH BILL</p>
        <p className="mt-2 border-b border-dashed border-slate-300 pb-1">Bolts ....... 2,400</p>
        <p className="pt-1">Total? <span className="line-through">6,200</span> 6,800</p>
      </Paper>
    ),
  },
  {
    x: 34, y: -30, r: 9,
    el: (
      <div className="w-56 rounded-2xl rounded-tl-sm bg-[#dcf8c6] shadow-xl p-3 text-[12px] text-slate-800">
        <p>Sir payment ennaachu? 🙏 Invoice anupunga pls</p>
        <p className="text-right text-[10px] text-slate-500 mt-1">10:42 pm ✓✓</p>
      </div>
    ),
  },
  {
    x: -36, y: 26, r: 6,
    el: (
      <Paper className="w-52 bg-[repeating-linear-gradient(#fff,#fff_19px,#cbd5e1_20px)] pt-5">
        <p className="font-[cursive] text-blue-900">Ravi — 4,500 pending</p>
        <p className="font-[cursive] text-blue-900">Kumar — paid? check</p>
        <p className="font-[cursive] text-red-600">GST file before 20th!!</p>
      </Paper>
    ),
  },
  {
    x: 35, y: 25, r: -8,
    el: (
      <div className="w-56 rounded-md bg-white shadow-xl border border-slate-300 text-[11px] overflow-hidden">
        <div className="bg-emerald-700 text-white px-2 py-1">sales_final_v3 (2).xlsx</div>
        {["A", "B", "C", "D"].map((r, i) => (
          <div key={r} className="grid grid-cols-3 border-t border-slate-200">
            {[r + (i + 1), "#REF!", i === 2 ? "=SUM(?" : "1,200"].map((c, k) => (
              <span key={k} className={`px-2 py-1 border-r border-slate-200 ${c.startsWith("#") || c.startsWith("=") ? "text-red-600" : ""}`}>
                {c}
              </span>
            ))}
          </div>
        ))}
      </div>
    ),
  },
  { x: -14, y: -37, r: 12, el: <div className="w-32 h-32 bg-yellow-200 shadow-xl p-3 text-[13px] font-[cursive] text-slate-800 rotate-2">Call CA about IGST vs CGST??</div> },
  {
    x: 13, y: 35, r: -4,
    el: (
      <Paper className="w-44 font-mono">
        <p>RECEIPT #?</p>
        <p className="text-slate-400">(lost the original)</p>
      </Paper>
    ),
  },
  {
    x: 43, y: -2, r: 14,
    el: (
      <div className="w-24 rounded-xl bg-slate-800 p-2 shadow-xl">
        <div className="rounded bg-lime-100 text-right font-mono text-sm px-1.5 py-1">18%×?</div>
        <div className="mt-1.5 grid grid-cols-3 gap-1">
          {[...Array(9)].map((_, i) => (
            <span key={i} className="h-3 rounded bg-slate-600" />
          ))}
        </div>
      </div>
    ),
  },
  {
    x: -44, y: -1, r: -14,
    el: (
      <Paper className="w-40">
        <p className="font-semibold">Challan No. ___</p>
        <p className="text-slate-400 mt-1">Date: ?? / ?? / ??</p>
      </Paper>
    ),
  },
];

const MessItem = ({ item, i, p, mobile }) => {
  const k = mobile ? 0.55 : 1;
  const a = 0.22 + i * 0.025;
  const b = a + 0.3;
  const x = useTransform(p, (v) => `${item.x * k * (1 - span(v, a, b))}vw`);
  const y = useTransform(p, (v) => `${item.y * k * (1 - span(v, a, b))}vh`);
  const rotate = useTransform(p, (v) => item.r * (1 - span(v, a, b)) + (span(v, a, b) * (i % 2 ? 6 : -6)));
  const scale = useTransform(p, (v) => 1 - 0.55 * span(v, a, b));
  const opacity = useTransform(p, (v) => 1 - span(v, b - 0.06, b + 0.04));
  const float = useTransform(p, (v) => Math.sin(v * 12 + i) * 6);
  return (
    <motion.div style={{ x, y, rotate, scale, opacity }} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 max-lg:scale-75">
      <motion.div style={{ y: float }}>{item.el}</motion.div>
    </motion.div>
  );
};

const TickLine = ({ text, i, ticks }) => {
  const opacity = useTransform(ticks, (v) => span(v, i * 0.2, i * 0.2 + 0.3));
  const x = useTransform(opacity, (o) => (1 - o) * -10);
  return (
    <motion.p style={{ opacity, x }} className="mt-4 flex items-center gap-2 text-slate-700 text-[13px]">
      <CheckCircle2 className="w-4 h-4 text-blue-600" />
      {text}
    </motion.p>
  );
};

export function MessyToSorted() {
  const ref = useRef(null);
  const mobile = useIsMobile();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const strike = useTransform(p, (v) => `${100 * span(v, 0.08, 0.2)}%`);
  const headA = useTransform(p, (v) => 1 - span(v, 0.22, 0.32));
  const headAY = useTransform(p, (v) => -40 * span(v, 0.22, 0.32));
  const cardScale = useTransform(p, (v) => 0.5 + 0.5 * span(v, 0.55, 0.7));
  const cardOp = useTransform(p, (v) => span(v, 0.52, 0.62));
  const glow = useTransform(p, (v) => span(v, 0.6, 0.75));
  const headB = useTransform(p, (v) => span(v, 0.68, 0.78));
  const headBY = useTransform(p, (v) => 40 * (1 - span(v, 0.68, 0.78)));
  const ticks = useTransform(p, (v) => span(v, 0.74, 0.86));
  const tint = useTransform(p, [0.3, 0.7], ["#ffffff", "#f3f7ff"]);

  return (
    <section ref={ref} className="relative h-[280vh]">
      <motion.div style={{ backgroundColor: tint }} className="sticky top-0 h-screen overflow-hidden">
        <motion.div style={{ opacity: headA, y: headAY }} className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center px-6 z-20 pointer-events-none">
          <p className="text-sm font-semibold text-red-500">Sound familiar?</p>
          <h2 className="mt-2 text-[clamp(1.9rem,4vw,3.6rem)] font-semibold tracking-[-0.035em] leading-[1.05] text-slate-900">
            Bills in notebooks, WhatsApp
            <br />
            and <span className="relative inline-block">
              Excel sheets
              <motion.span style={{ width: strike }} className="absolute left-0 top-1/2 h-[5px] -translate-y-1/2 rounded-full bg-red-500" />
            </span>
          </h2>
        </motion.div>

        {MESS.map((item, i) => (
          <MessItem key={i} item={item} i={i} p={p} mobile={mobile} />
        ))}

        <div className="absolute inset-0 flex flex-col items-center justify-center gap-10 px-6 z-10">
          <motion.div style={{ opacity: headB, y: headBY }} className="text-center">
            <p className="text-sm font-semibold text-blue-600">With Bill AI</p>
            <h2 className="mt-2 text-[clamp(1.9rem,4vw,3.6rem)] font-semibold tracking-[-0.035em] leading-[1.05] text-slate-900">One clean desk for every bill.</h2>
            <p className="mt-3 mx-auto max-w-2xl text-sm sm:text-base text-slate-600">Clients, GST, payments and reports in one place. No more hunting through chats and notebooks.</p>
          </motion.div>

          <motion.div style={{ scale: cardScale, opacity: cardOp }} className="relative w-[420px] max-w-[88vw]">
            <motion.div style={{ opacity: glow }} className="absolute -inset-10 rounded-[40px] bg-blue-500/25 blur-3xl" />
            <div className="relative rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 text-[14px]">
              <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                <p className="font-semibold text-slate-900">
                  Bill AI<span className="text-blue-600">.</span>
                </p>
                <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-xs font-medium">INV-0142</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4">
                {["Clients & GSTIN saved", "GST worked out", "Payment tracked", "Ready for your CA"].map((t, i) => (
                  <TickLine key={t} text={t} i={i} ticks={ticks} />
                ))}
              </div>
              <div className="mt-5 pt-4 border-t border-dashed border-slate-200 flex items-baseline justify-between">
                <span className="text-slate-500">Total incl. GST</span>
                <span className="text-xl font-semibold text-slate-900">₹1,18,000</span>
              </div>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
}

/* ================================================================== */
/* Invoice journey: a winding road. One bill travels along it as you  */
/* scroll and each stop opens a card when the bill reaches it.        */
/* ================================================================== */
const STAGES = [
  { key: "quote", icon: FileSignature, label: "Quote", chip: "Quote sent", tone: "bg-slate-100 text-slate-700", text: "Items, rates and GST in a clean quotation." },
  { key: "invoice", icon: FileText, label: "GST invoice", chip: "GST applied", tone: "bg-blue-100 text-blue-700", text: "One click converts it. HSN, CGST / SGST or IGST filled in." },
  { key: "challan", icon: Truck, label: "Challan", chip: "Dispatched", tone: "bg-amber-100 text-amber-700", text: "A delivery challan travels with the goods." },
  { key: "link", icon: Link2, label: "Pay link", chip: "Link opened", tone: "bg-violet-100 text-violet-700", text: "Razorpay link on WhatsApp or email. UPI, card, net banking." },
  { key: "paid", icon: CheckCircle2, label: "Paid", chip: "₹1,18,000 received", tone: "bg-emerald-100 text-emerald-700", text: "Recorded against the invoice, partial payments and TDS too." },
  { key: "report", icon: BarChart3, label: "Report", chip: "In GST summary", tone: "bg-indigo-100 text-indigo-700", text: "Revenue, dues and GST totals update instantly." },
];

// Road drawn in a 1200 x 470 box; the six stops sit on its peaks and dips
const VB_W = 1200;
const VB_H = 470;
const STOPS = [
  [60, 320],
  [276, 160],
  [492, 320],
  [708, 160],
  [924, 320],
  [1140, 160],
];
const ROAD = "M60 320 C 168 320, 168 160, 276 160 S 384 320, 492 320 S 600 160, 708 160 S 816 320, 924 320 S 1032 160, 1140 160";
const pct = (x, y) => ({ left: `${(x / VB_W) * 100}%`, top: `${(y / VB_H) * 100}%` });

function StopCard({ stage, i, reached }) {
  const [x, y] = STOPS[i];
  const below = y > 240;
  return (
    <div className="absolute w-[17%] min-w-[170px]" style={{ ...pct(x, y), transform: `translate(-50%, ${below ? "34px" : "calc(-100% - 34px)"})` }}>
      <motion.div
        initial={false}
        animate={reached ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: below ? -14 : 14, scale: 0.92 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="rounded-2xl bg-white border border-slate-200 shadow-[0_20px_40px_-24px_rgba(15,23,42,0.45)] p-4">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <stage.icon className="w-4 h-4" />
          </span>
          <span className="font-semibold text-slate-900 text-sm">{stage.label}</span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">{stage.text}</p>
      </motion.div>
    </div>
  );
}

function JourneyMobile() {
  return (
    <section id="how-it-works" className="py-24 bg-white">
      <div className="px-5">
        <Kicker>The journey of one bill</Kicker>
        <h2 className="mt-3 text-[2rem] font-semibold tracking-[-0.035em] leading-[1.05] text-slate-900">From quote to paid, on one road.</h2>
        <ol className="relative mt-10 space-y-6 pl-14">
          <span className="absolute left-5 top-2 bottom-2 w-[3px] rounded-full bg-gradient-to-b from-blue-600 via-blue-400 to-indigo-500" />
          {STAGES.map((s, i) => (
            <motion.li
              key={s.key}
              initial={{ opacity: 0, x: 24 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.5, delay: i * 0.05, ease: EASE }}
              className="relative rounded-2xl bg-white border border-slate-200 shadow-sm p-4"
            >
              <span className="absolute -left-[50px] top-4 w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center ring-4 ring-white">
                <s.icon className="w-4 h-4" />
              </span>
              <p className="font-semibold text-slate-900">{s.label}</p>
              <p className="mt-1 text-sm text-slate-500">{s.text}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function JourneyRoad() {
  const ref = useRef(null);
  const pathRef = useRef(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const t = useTransform(p, (v) => span(v, 0.08, 0.9));
  const smooth = useSpring(t, { stiffness: 120, damping: 26 });
  const tokenX = useMotionValue("5%");
  const tokenY = useMotionValue("68%");
  const tilt = useMotionValue(0);

  useMotionValueEvent(smooth, "change", (v) => {
    const path = pathRef.current;
    if (!path) return;
    const len = path.getTotalLength();
    const pt = path.getPointAtLength(v * len);
    const ahead = path.getPointAtLength(Math.min(len, v * len + 4));
    tokenX.set(`${(pt.x / VB_W) * 100}%`);
    tokenY.set(`${(pt.y / VB_H) * 100}%`);
    tilt.set((Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180) / Math.PI / 3);
  });
  useMotionValueEvent(t, "change", (v) => setActive(Math.min(5, Math.floor(v * 5 + 0.08))));

  const stage = STAGES[active];

  return (
    <section id="how-it-works" ref={ref} className="relative h-[480vh] bg-white">
      <div className="sticky top-0 h-screen overflow-hidden flex flex-col justify-center">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_60%_50%_at_50%_60%,#eff6ff_0%,transparent_70%)]" />
        <div className="relative w-full max-w-[1320px] mx-auto px-8 pt-10">
          <div className="flex items-end justify-between gap-8">
            <div>
              <Kicker>The journey of one bill</Kicker>
              <h2 className="mt-3 text-[clamp(2rem,3.6vw,3.4rem)] font-semibold tracking-[-0.035em] leading-[1.05] text-slate-900">
                From quote to paid,
                <br />
                <span className="text-slate-400">on one road.</span>
              </h2>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-slate-400 uppercase tracking-[0.18em]">Now</p>
              <div className="relative h-[1.3em] overflow-hidden text-[clamp(1.4rem,2.4vw,2.2rem)] font-semibold tracking-tight text-blue-600">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={stage.key} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "-100%" }} transition={{ duration: 0.4, ease: EASE }} className="block">
                    {stage.label}
                  </motion.span>
                </AnimatePresence>
              </div>
              <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-slate-900 text-white pl-1 pr-3 py-1 text-xs">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${stage.tone}`}>{stage.chip}</span>
                INV-0142 · ₹1,18,000
              </p>
            </div>
          </div>

          <div className="relative mt-10 mx-auto aspect-[1200/470] w-[min(100%,calc((100vh-380px)*1200/470))]">
            <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="kd-road" x1="0" x2="1">
                  <stop offset="0%" stopColor="#2563eb" />
                  <stop offset="100%" stopColor="#6366f1" />
                </linearGradient>
              </defs>
              {/* road bed */}
              <path d={ROAD} fill="none" stroke="#e2e8f0" strokeWidth="26" strokeLinecap="round" />
              <path d={ROAD} fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="10 14" strokeLinecap="round" />
              {/* travelled part */}
              <motion.path d={ROAD} fill="none" stroke="url(#kd-road)" strokeWidth="26" strokeLinecap="round" style={{ pathLength: smooth }} opacity="0.9" />
              <path ref={pathRef} d={ROAD} fill="none" stroke="none" />
              {STOPS.map(([x, y], i) => (
                <g key={i}>
                  <circle cx={x} cy={y} r="17" fill="#fff" stroke={i <= active ? "#2563eb" : "#cbd5e1"} strokeWidth="4" style={{ transition: "stroke .3s" }} />
                  <circle cx={x} cy={y} r="7" fill={i <= active ? "#2563eb" : "#cbd5e1"} style={{ transition: "fill .3s" }} />
                </g>
              ))}
            </svg>

            {STAGES.map((s, i) => (
              <StopCard key={s.key} stage={s} i={i} reached={i <= active} />
            ))}

            {/* the travelling bill */}
            <motion.div style={{ left: tokenX, top: tokenY }} className="absolute z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
              <span className="absolute inset-0 rounded-full bg-blue-500/40 animate-ping" />
              <motion.span style={{ rotate: tilt }} className="relative w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center ring-4 ring-white shadow-[0_12px_30px_-8px_rgba(37,99,235,0.8)]">
                <Receipt className="w-5 h-5" />
              </motion.span>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function InvoiceJourney() {
  const mobile = useIsMobile();
  return mobile ? <JourneyMobile /> : <JourneyRoad />;
}
