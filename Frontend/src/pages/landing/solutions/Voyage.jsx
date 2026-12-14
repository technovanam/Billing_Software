/**
 * Solutions design "Voyage": scrolling down drives the page sideways. A pinned
 * track carries an intro panel and one tall panel per business type; giant
 * index numbers drift at a different speed (parallax), icons spin in, and
 * each panel's points cascade as it reaches the centre. A progress rail and
 * counter ride along the bottom. On phones the panels stack vertically.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useScroll, useTransform, useSpring } from "framer-motion";
import { Check, ArrowDown } from "lucide-react";
import { INDUSTRIES, ACCENT, EASE } from "./data";
import { useIsMobile } from "../home/shared";
import { Goals, Cta } from "./Closing";

const N = INDUSTRIES.length;

function Panel({ ind, i, progress }) {
  const color = ACCENT[ind.tone];
  // the big number slides against the track for depth
  const numX = useTransform(progress, [0, 1], [`${(i + 1) * 18}%`, `${(i + 1) * 18 - 140}%`]);
  return (
    <article className="relative shrink-0 w-[82vw] max-w-[1100px] h-[72vh] rounded-[40px] overflow-hidden flex" style={{ background: `linear-gradient(145deg, ${color}14, ${color}05 60%, #fff)` }}>
      <motion.span style={{ x: numX, WebkitTextStroke: `2px ${color}33` }} className="absolute -bottom-[6vh] left-0 text-[38vh] font-bold leading-none tracking-[-0.06em] text-transparent select-none pointer-events-none">
        0{i + 1}
      </motion.span>
      <div className="relative grid grid-cols-[1.1fr_1fr] gap-12 w-full p-14">
        <div className="flex flex-col">
          <motion.span initial={{ rotate: -120, scale: 0 }} whileInView={{ rotate: 0, scale: 1 }} viewport={{ amount: 0.6 }} transition={{ type: "spring", stiffness: 180, damping: 14 }} className="w-16 h-16 rounded-3xl flex items-center justify-center text-white shadow-lg" style={{ background: color, boxShadow: `0 20px 40px -18px ${color}` }}>
            <ind.icon className="w-8 h-8" />
          </motion.span>
          <motion.div className="mt-10 overflow-hidden" initial="hide" whileInView="show" viewport={{ amount: 0.6 }}>
            <motion.h3 variants={{ hide: { y: "110%" }, show: { y: 0 } }} transition={{ duration: 0.9, ease: EASE }} className="text-[clamp(2.4rem,4.4vw,4.4rem)] font-semibold leading-[1] tracking-[-0.05em] text-slate-900">
              {ind.title}
            </motion.h3>
          </motion.div>
          <motion.p initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ amount: 0.6 }} transition={{ delay: 0.2, duration: 0.7 }} className="mt-5 max-w-md text-xl text-slate-600">
            {ind.tagline}
          </motion.p>
          <div className="mt-auto flex flex-wrap gap-2">
            {ind.modules.map((m, k) => (
              <motion.span key={m} initial={{ opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ amount: 0.6 }} transition={{ delay: 0.5 + k * 0.08, type: "spring", stiffness: 300, damping: 18 }} className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold shadow-sm" style={{ color }}>
                {m}
              </motion.span>
            ))}
          </div>
        </div>
        <div className="self-center rounded-[32px] bg-white/90 backdrop-blur p-9 shadow-[0_40px_80px_-50px_rgba(15,23,42,0.5)]">
          <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color }}>
            With Bill AI
          </p>
          <ul className="mt-6 space-y-4">
            {ind.points.map((p, k) => (
              <motion.li key={p} initial={{ opacity: 0, x: 60, filter: "blur(6px)" }} whileInView={{ opacity: 1, x: 0, filter: "blur(0px)" }} viewport={{ amount: 0.6 }} transition={{ delay: 0.25 + k * 0.12, duration: 0.7, ease: EASE }} className="flex items-start gap-3 text-[17px] text-slate-800">
                <span className="mt-0.5 w-6 h-6 shrink-0 rounded-full flex items-center justify-center" style={{ background: color }}>
                  <Check className="w-3.5 h-3.5 text-white" strokeWidth={3.5} />
                </span>
                {p}
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

function Track() {
  const ref = useRef(null);
  const track = useRef(null);
  const [dist, setDist] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.4 });
  const x = useTransform(smooth, (v) => -v * dist);
  const bar = useTransform(smooth, [0, 1], ["0%", "100%"]);
  const [idx, setIdx] = useState(0);

  useLayoutEffect(() => {
    const measure = () => track.current && setDist(track.current.scrollWidth - window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  useEffect(() => smooth.on("change", (v) => setIdx(Math.min(N, Math.max(1, Math.round(v * N + 0.4))))), [smooth]);

  return (
    <section ref={ref} className="relative bg-white" style={{ height: `${(N + 1) * 100}vh` }}>
      <div className="sticky top-0 h-screen overflow-hidden flex flex-col justify-center">
        <motion.div ref={track} style={{ x }} className="flex items-center gap-8 pl-[8vw] pr-[9vw] will-change-transform">
          <div className="shrink-0 w-[62vw] max-w-[860px]">
            <div className="overflow-hidden">
              <motion.h1 initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1.1, ease: EASE }} className="text-[clamp(3rem,7vw,7.4rem)] font-semibold leading-[0.95] tracking-[-0.055em] text-slate-900">
                Six trades.
              </motion.h1>
            </div>
            <div className="overflow-hidden">
              <motion.h1 initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1.1, delay: 0.12, ease: EASE }} className="text-[clamp(3rem,7vw,7.4rem)] font-semibold leading-[0.95] tracking-[-0.055em] text-blue-600">
                One desk.
              </motion.h1>
            </div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-8 max-w-md text-xl text-slate-600">
              Keep scrolling. We&apos;ll walk you through how Bill AI fits each kind of business.
            </motion.p>
            <motion.span animate={{ x: [0, 14, 0] }} transition={{ duration: 1.6, repeat: Infinity }} className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              Scroll <ArrowDown className="w-4 h-4 -rotate-90" />
            </motion.span>
          </div>
          {INDUSTRIES.map((ind, i) => (
            <Panel key={ind.id} ind={ind} i={i} progress={smooth} />
          ))}
        </motion.div>

        <div className="absolute left-[8vw] right-[8vw] bottom-8 flex items-center gap-5">
          <span className="text-sm font-semibold tabular-nums text-slate-900 w-14">
            {String(idx).padStart(2, "0")} / {String(N).padStart(2, "0")}
          </span>
          <div className="relative flex-1 h-[3px] rounded-full bg-slate-200 overflow-hidden">
            <motion.div style={{ width: bar }} className="absolute inset-y-0 left-0 bg-blue-600 rounded-full" />
          </div>
        </div>
      </div>
    </section>
  );
}

function MobileList() {
  return (
    <section className="pt-32 pb-16 bg-white px-5">
      <h1 className="text-5xl font-semibold leading-[0.95] tracking-[-0.05em] text-slate-900">
        Six trades. <span className="text-blue-600">One desk.</span>
      </h1>
      <div className="mt-12 space-y-5">
        {INDUSTRIES.map((ind, i) => {
          const color = ACCENT[ind.tone];
          return (
            <motion.article key={ind.id} initial={{ opacity: 0, y: 60 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.7, ease: EASE }} className="rounded-[28px] p-6" style={{ background: `${color}10` }}>
              <div className="flex items-center justify-between">
                <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-white" style={{ background: color }}>
                  <ind.icon className="w-6 h-6" />
                </span>
                <span className="text-4xl font-bold tracking-tight" style={{ color: `${color}55` }}>
                  0{i + 1}
                </span>
              </div>
              <h3 className="mt-5 text-2xl font-semibold text-slate-900">{ind.title}</h3>
              <p className="mt-1 text-slate-600">{ind.tagline}</p>
              <ul className="mt-5 space-y-2.5">
                {ind.points.map((p) => (
                  <li key={p} className="flex items-start gap-2.5 text-sm text-slate-800">
                    <Check className="w-4 h-4 mt-0.5 shrink-0" style={{ color }} strokeWidth={3} /> {p}
                  </li>
                ))}
              </ul>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}

export default function Voyage() {
  const mobile = useIsMobile();
  return (
    <>
      {mobile ? <MobileList /> : <Track />}
      <Goals />
      <Cta />
    </>
  );
}
