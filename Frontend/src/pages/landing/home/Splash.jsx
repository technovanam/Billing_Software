/**
 * Opening splash: digits roll like a meter to a rupee total, then the screen
 * splits open into "Bill" and "AI" to reveal the page.
 */
import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { NAVY, Odometer } from "./shared";

const SEEN_KEY = "kd-splash-seen";

const lockScroll = (on) => {
  document.body.style.overflow = on ? "hidden" : "";
  if (on) window.__lenis?.stop?.();
  else window.__lenis?.start?.();
};

/* ------------------------------------------------------------------ */
/* Meter roll + split                                                 */
/* ------------------------------------------------------------------ */
function SplashMeter({ onDone }) {
  const [split, setSplit] = useState(false);
  useEffect(() => {
    const t1 = setTimeout(() => setSplit(true), 2900);
    const t2 = setTimeout(onDone, 3900);
    return () => [t1, t2].forEach(clearTimeout);
  }, [onDone]);
  const half = "absolute top-0 bottom-0 w-1/2 flex items-center overflow-hidden";
  const word = "text-[clamp(2.6rem,8vw,7rem)] font-semibold tracking-[-0.04em] text-white";
  return (
    <div className="fixed inset-0 z-[100] pointer-events-none">
      <motion.div className={`${half} left-0 justify-end pr-[0.15em]`} style={{ background: NAVY }} animate={split ? { x: "-100%" } : { x: 0 }} transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}>
        <motion.span className={word} initial={{ opacity: 0 }} animate={{ opacity: split ? 1 : 0 }} transition={{ duration: 0.2 }}>Bill</motion.span>
      </motion.div>
      <motion.div className={`${half} right-0 justify-start pl-[0.15em]`} style={{ background: NAVY }} animate={split ? { x: "100%" } : { x: 0 }} transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}>
        <motion.span className={word} initial={{ opacity: 0 }} animate={{ opacity: split ? 1 : 0 }} transition={{ duration: 0.2 }}>
          AI<span className="text-blue-500">.</span>
        </motion.span>
      </motion.div>
      <motion.div
        className="absolute inset-0 flex flex-col items-center justify-center"
        animate={split ? { opacity: 0, scale: 0.9 } : { opacity: 1, scale: 1 }}
        transition={{ duration: 0.25 }}
      >
        <div className="rounded-2xl border border-white/10 bg-white/5 px-8 py-6 shadow-[inset_0_2px_12px_rgba(0,0,0,0.5)]">
          <Odometer value="₹1,18,000" className="text-[clamp(2.6rem,7vw,6rem)] font-semibold text-white tracking-tight" />
        </div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mt-5 text-sm uppercase tracking-[0.3em] text-blue-300">
          Every rupee, counted
        </motion.p>
      </motion.div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Controller                                                          */
/* ------------------------------------------------------------------ */
/**
 * Plays the splash once per browser (add ?splash to the URL to replay it)
 * and calls onReady when the page underneath may start its own animations.
 */
export function SplashController({ onReady }) {
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(() => {
    if (reduce) return false;
    if (new URLSearchParams(window.location.search).has("splash")) return true;
    try {
      return localStorage.getItem(SEEN_KEY) !== "1";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!playing) onReady();
  }, [playing, onReady]);

  useEffect(() => {
    if (!playing) return undefined;
    lockScroll(true);
    return () => lockScroll(false);
  }, [playing]);

  const done = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* storage blocked */
    }
    setPlaying(false);
  }, []);

  return playing ? <SplashMeter onDone={done} /> : null;
}
