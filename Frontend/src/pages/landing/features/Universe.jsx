/**
 * Features design 3, "Universe": every feature starts as a chip floating in
 * 3D space; as you scroll they fly into eight clusters, one per area. Below,
 * a wall of area cards with a cursor spotlight, magnetic tilt and
 * scramble-text titles. Clicking a card opens it in place to show every
 * feature and a live screen.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence, LayoutGroup, useScroll, useTransform, useMotionValue, useSpring } from "framer-motion";
import { ArrowRight, Plus, X } from "lucide-react";
import { CATEGORIES, TOTAL_FEATURES, ACCENT } from "./data";
import { ModuleScreen } from "./screens";
import { span, useIsMobile } from "../home/shared";

const EASE = [0.22, 1, 0.36, 1];
const ease = (t) => 1 - Math.pow(1 - t, 3);

// Seeded random so the scatter is the same on every load
function rand(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const CHIPS = CATEGORIES.flatMap((c, g) =>
  c.items.map((it, k) => {
    const s = g * 20 + k + 1;
    const col = g % 4;
    const row = Math.floor(g / 4);
    return {
      key: `${c.id}-${it.title}`,
      title: it.title,
      icon: it.icon,
      accent: ACCENT[c.id],
      g,
      // scatter (vw / vh from centre) and depth
      sx: (rand(s) - 0.5) * 92,
      sy: (rand(s + 0.5) - 0.5) * 84,
      sz: rand(s + 0.25),
      sr: (rand(s + 0.75) - 0.5) * 40,
      // cluster target
      tx: -33 + col * 22 + ((k % 2) - 0.5) * 10.4,
      ty: (row ? 12 : -26) + Math.floor(k / 2) * 4.6,
    };
  }),
);

function Chip({ chip, p }) {
  const a = 0.12 + chip.g * 0.035;
  const b = a + 0.42;
  const t = useTransform(p, (v) => ease(span(v, a, b)));
  const x = useTransform(t, (v) => `${chip.sx + (chip.tx - chip.sx) * v}vw`);
  const y = useTransform(t, (v) => `${chip.sy + (chip.ty - chip.sy) * v}vh`);
  const rotate = useTransform(t, (v) => chip.sr * (1 - v));
  const scale = useTransform(t, (v) => 0.6 + chip.sz * 0.7 + (1 - (0.6 + chip.sz * 0.7)) * v);
  const blur = useTransform(t, (v) => `blur(${(1 - chip.sz) * 3 * (1 - v)}px)`);
  const opacity = useTransform(t, (v) => 0.35 + chip.sz * 0.5 + (1 - (0.35 + chip.sz * 0.5)) * v);
  return (
    <motion.div style={{ x, y, rotate, scale, filter: blur, opacity }} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 will-change-transform">
      <span className="inline-flex w-[9.6vw] min-w-[120px] items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-[0_10px_24px_-14px_rgba(15,23,42,0.5)]">
        <chip.icon className="w-3.5 h-3.5 shrink-0" style={{ color: chip.accent }} />
        <span className="truncate">{chip.title}</span>
      </span>
    </motion.div>
  );
}

function ClusterLabel({ cat, g, p }) {
  const opacity = useTransform(p, (v) => span(v, 0.62 + g * 0.02, 0.74 + g * 0.02));
  const y = useTransform(opacity, (o) => (1 - o) * 12);
  const col = g % 4;
  const row = Math.floor(g / 4);
  return (
    <motion.p
      style={{ opacity, y, left: `calc(50% + ${-33 + col * 22}vw)`, top: `calc(50% + ${(row ? 12 : -26) - 5.2}vh)` }}
      className="absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 whitespace-nowrap"
    >
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ACCENT[cat.id] }} /> {cat.label}
    </motion.p>
  );
}

function UniverseHero() {
  const ref = useRef(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const headOpacity = useTransform(p, (v) => 1 - span(v, 0, 0.14));
  const headScale = useTransform(p, (v) => 1 + 0.3 * span(v, 0, 0.14));
  const headBlur = useTransform(p, (v) => `blur(${12 * span(v, 0, 0.14)}px)`);
  const endOpacity = useTransform(p, (v) => span(v, 0.78, 0.9));

  return (
    <section ref={ref} className="relative h-[320vh] bg-[radial-gradient(ellipse_at_center,#eef4ff_0%,#ffffff_60%)]">
      <div className="sticky top-0 h-screen overflow-hidden">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
          {CHIPS.map((c) => (
            <Chip key={c.key} chip={c} p={p} />
          ))}
          {CATEGORIES.map((c, g) => (
            <ClusterLabel key={c.id} cat={c} g={g} p={p} />
          ))}
        </motion.div>

        <motion.div style={{ opacity: headOpacity, scale: headScale, filter: headBlur }} className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
          <p className="rounded-full bg-slate-900 text-white px-4 py-1.5 text-xs font-medium">Features</p>
          <h1 className="mt-6 text-[clamp(3rem,9vw,8.5rem)] font-semibold leading-[0.95] tracking-[-0.055em] text-slate-900">
            {TOTAL_FEATURES} features.
            <br />
            <span className="text-blue-600">One desk.</span>
          </h1>
          <p className="mt-6 text-slate-500">Scroll to bring order to the chaos</p>
        </motion.div>

        <motion.p style={{ opacity: endOpacity }} className="absolute bottom-[7vh] inset-x-0 text-center text-sm text-slate-500">
          Every feature, in its place. Explore each area below.
        </motion.p>
      </div>
    </section>
  );
}

/* --------------------------------------------------------- scramble */
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ₹%#0123456789";
function useScramble(text, trigger) {
  const [out, setOut] = useState(text);
  useEffect(() => {
    if (!trigger) return undefined;
    let frame = 0;
    const total = 14;
    const id = setInterval(() => {
      frame += 1;
      setOut(
        [...text]
          .map((ch, i) => (ch === " " || i < (frame / total) * text.length ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join(""),
      );
      if (frame >= total) clearInterval(id);
    }, 35);
    return () => clearInterval(id);
  }, [text, trigger]);
  return trigger ? out : text;
}

/* ------------------------------------------------------------- wall */
const SPANS = ["lg:col-span-2", "", "", "lg:col-span-2", "lg:col-span-2", "", "", "lg:col-span-2"];

function WallCard({ cat, index, open, onOpen, onClose }) {
  const [hover, setHover] = useState(0);
  const title = useScramble(cat.label, hover);
  const accent = ACCENT[cat.id];
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), { stiffness: 200, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-6, 6]), { stiffness: 200, damping: 18 });

  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
    if (!open) {
      mx.set((e.clientX - r.left) / r.width - 0.5);
      my.set((e.clientY - r.top) / r.height - 0.5);
    }
  };
  const leave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <motion.div
      layout
      transition={{ layout: { duration: 0.6, ease: EASE } }}
      onMouseMove={move}
      onMouseLeave={leave}
      onMouseEnter={() => setHover((h) => h + 1)}
      style={{ rotateX: open ? 0 : rx, rotateY: open ? 0 : ry, transformPerspective: 1000 }}
      className={`group relative rounded-[28px] bg-white border border-slate-200 overflow-hidden ${open ? "lg:col-span-4" : SPANS[index]}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: `radial-gradient(360px circle at var(--mx) var(--my), ${accent}22, transparent 70%)` }}
      />
      {!open ? (
        <motion.button layout="position" type="button" onClick={onOpen} className="relative w-full h-full min-h-[220px] p-7 text-left flex flex-col cursor-pointer">
          <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-white" style={{ backgroundColor: accent }}>
            <cat.icon className="w-5 h-5" />
          </span>
          <span className="mt-6 font-mono text-[13px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>
            {title}
          </span>
          <span className="mt-2 text-xl font-semibold tracking-tight text-slate-900 leading-snug">{cat.title}</span>
          <span className="mt-auto pt-6 flex items-center justify-between text-sm text-slate-500">
            {cat.items.length} features
            <span className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center group-hover:bg-slate-900 group-hover:text-white group-hover:border-slate-900 transition-colors">
              <Plus className="w-4 h-4" />
            </span>
          </span>
        </motion.button>
      ) : (
        <motion.div layout="position" className="relative p-7 sm:p-10">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="inline-flex items-center gap-2 font-mono text-[13px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>
                <cat.icon className="w-4 h-4" /> {cat.label}
              </p>
              <h3 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{cat.title}</h3>
              <p className="mt-2 max-w-2xl text-slate-600">{cat.desc}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-900 hover:text-white flex items-center justify-center cursor-pointer transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-8 grid lg:grid-cols-[1fr_1fr] gap-8 items-start">
            <ul className="grid sm:grid-cols-2 gap-3">
              {cat.items.map((it, i) => (
                <motion.li key={it.title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.05 }} className="rounded-2xl bg-slate-50 p-4">
                  <it.icon className="w-4 h-4" style={{ color: accent }} />
                  <p className="mt-2 text-sm font-semibold text-slate-900">{it.title}</p>
                  <p className="text-xs text-slate-500">{it.desc}</p>
                </motion.li>
              ))}
            </ul>
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3, duration: 0.5, ease: EASE }} className="rounded-2xl border border-slate-200 p-5 h-[340px] shadow-sm">
              <ModuleScreen id={cat.id} />
            </motion.div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

function Wall() {
  const [open, setOpen] = useState(-1);
  return (
    <section id="areas" className="py-28 bg-slate-50">
      <div className="w-full max-w-[1320px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <h2 className="text-[clamp(2.2rem,4.4vw,4rem)] font-semibold tracking-[-0.045em] leading-[1.02] text-slate-900">
            Eight areas.
            <br />
            <span className="text-slate-400">Open any of them.</span>
          </h2>
          <p className="text-slate-500 max-w-sm">Hover to wake a card up, click to see every feature inside and a live screen.</p>
        </div>
        <LayoutGroup>
          <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 grid-flow-row-dense gap-4">
            {CATEGORIES.map((c, i) => (
              <WallCard key={c.id} cat={c} index={i} open={open === i} onOpen={() => setOpen(i)} onClose={() => setOpen(-1)} />
            ))}
          </div>
        </LayoutGroup>
      </div>
    </section>
  );
}

function UniverseEnd() {
  const [hover, setHover] = useState(0);
  const text = useScramble("READY WHEN YOU ARE", hover);
  return (
    <section className="py-32 bg-white text-center px-5" onMouseEnter={() => setHover((h) => h + 1)}>
      <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} onViewportEnter={() => setHover((h) => h + 1)} className="font-mono text-sm font-semibold tracking-[0.2em] text-blue-600">
        {text}
      </motion.p>
      <motion.h2 initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8, ease: EASE }} className="mt-5 text-[clamp(2.4rem,6vw,5.4rem)] font-semibold tracking-[-0.05em] leading-[0.98] text-slate-900">
        Put every feature
        <br />
        to work today.
      </motion.h2>
      <div className="mt-10 flex flex-col sm:flex-row gap-3 justify-center">
        <Link to="/signin" className="group inline-flex items-center justify-center gap-2 h-14 px-8 rounded-full bg-slate-900 text-white font-semibold hover:bg-blue-600 transition-colors">
          Try the live demo <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
        </Link>
        <Link to="/contact" className="inline-flex items-center justify-center h-14 px-8 rounded-full border border-slate-300 text-slate-800 font-semibold hover:border-slate-900 transition-colors">
          Talk to us
        </Link>
      </div>
    </section>
  );
}

function UniverseMobileHero() {
  return (
    <section className="pt-32 pb-12 px-5 text-center bg-[radial-gradient(ellipse_at_top,#eef4ff_0%,#ffffff_70%)]">
      <h1 className="text-5xl font-semibold leading-[0.95] tracking-[-0.05em] text-slate-900">
        {TOTAL_FEATURES} features.
        <br />
        <span className="text-blue-600">One desk.</span>
      </h1>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {CHIPS.slice(0, 14).map((c, i) => (
          <motion.span key={c.key} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 + i * 0.04 }} className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs text-slate-700">
            <c.icon className="w-3.5 h-3.5" style={{ color: c.accent }} /> {c.title}
          </motion.span>
        ))}
      </div>
    </section>
  );
}

export default function Universe() {
  const mobile = useIsMobile();
  return (
    <>
      <AnimatePresence initial={false}>{mobile ? <UniverseMobileHero key="m" /> : <UniverseHero key="d" />}</AnimatePresence>
      <Wall />
      <UniverseEnd />
    </>
  );
}
