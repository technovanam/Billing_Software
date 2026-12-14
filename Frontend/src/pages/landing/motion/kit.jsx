/**
 * Shared motion building blocks for the marketing pages, ported from the
 * Techno Vanam site (same timings, easings and scroll maths) and recoloured
 * for Bill AI: blue-600 accent on white, Mazzard type.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion, useScroll, useTransform, animate } from "framer-motion";

/* ------------------------------------------------------------------ */
/* Tokens and maths                                                    */
/* ------------------------------------------------------------------ */
export const ACCENT = "#2563eb"; // Tailwind blue-600
export const INK = "#0b0b0b";
export const CREAM = "#eef2f7";
export const EASE = [0.76, 0, 0.24, 1];
export const EASE_OUT = [0.22, 1, 0.36, 1];

export const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
export const span = (v, a, b) => clamp01((v - a) / (b - a));
export const lerp = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ */
/* Viewport hooks                                                      */
/* ------------------------------------------------------------------ */
const MOBILE_QUERY = "(max-width: 1023.98px)";

export const useIsMobile = () => {
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return mobile;
};

export const useWindowSize = () => {
  const read = () => (typeof window === "undefined" ? { w: 1536, h: 864 } : { w: window.innerWidth, h: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setSize(read()));
    };
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  return size;
};

/* ------------------------------------------------------------------ */
/* TileArt: small animated SVG "screens" used inside headlines/tiles    */
/*   look 1 = soft colour fields (loader), look 3 = mini billing UI     */
/* ------------------------------------------------------------------ */
const loop = (duration, extra = {}) => ({ duration, repeat: Infinity, repeatType: "mirror", ease: "easeInOut", ...extra });

const COLOUR_SETS = [
  [ACCENT, "#bfdbfe", INK],
  [INK, ACCENT, "#3f3f46"],
  [CREAM, ACCENT, "#60a5fa"],
];
const Colour = ({ i }) => {
  const [bg, a, b] = COLOUR_SETS[i % 3];
  return (
    <>
      <rect width="200" height="120" fill={bg} />
      <motion.circle r="70" fill={a} initial={{ cx: 40, cy: 30 }} animate={{ cx: 150, cy: 90 }} transition={loop(6)} style={{ filter: "blur(22px)" }} />
      <motion.circle r="50" fill={b} initial={{ cx: 170, cy: 20 }} animate={{ cx: 60, cy: 100 }} transition={loop(7)} style={{ filter: "blur(26px)" }} opacity="0.75" />
    </>
  );
};

// Mini billing UI: an invoice, a revenue chart and line items.
const MiniUI = ({ i }) => {
  const k = i % 3;
  if (k === 0) {
    return (
      <>
        <rect width="200" height="120" fill={CREAM} />
        <rect x="26" y="18" width="148" height="84" rx="8" fill="#fff" />
        <rect x="38" y="28" width="40" height="8" rx="4" fill={INK} opacity="0.8" />
        {[0, 1, 2].map((n) => (
          <motion.rect key={n} x="38" y={46 + n * 12} height="6" rx="3" fill={INK} opacity="0.15" initial={{ width: 0 }} animate={{ width: 92 - n * 14 }} transition={loop(2, { delay: n * 0.15 })} />
        ))}
        <motion.rect x="120" y="80" height="12" rx="6" fill={ACCENT} initial={{ width: 0 }} animate={{ width: 42 }} transition={loop(2.2, { delay: 0.4 })} />
      </>
    );
  }
  if (k === 1) {
    const bars = [40, 64, 52, 82, 70];
    return (
      <>
        <rect width="200" height="120" fill={INK} />
        {bars.map((h, n) => (
          <motion.rect key={n} x={34 + n * 28} width="18" rx="4" fill={n === 3 ? ACCENT : "#3f3f46"} initial={{ height: 10, y: 96 }} animate={{ height: h, y: 106 - h }} transition={loop(1.6, { delay: n * 0.12 })} />
        ))}
      </>
    );
  }
  const lines = [[24, 70, ACCENT], [36, 96, "#a1a1aa"], [36, 60, "#a1a1aa"], [24, 84, ACCENT], [36, 50, "#a1a1aa"]];
  return (
    <>
      <rect width="200" height="120" fill="#18181b" />
      {lines.map(([x, w, c], n) => (
        <motion.rect key={n} x={x} y={22 + n * 17} height="8" rx="4" fill={c} initial={{ width: 0 }} animate={{ width: w }} transition={loop(1.8, { delay: n * 0.15 })} />
      ))}
    </>
  );
};

/** Fills its parent (give the parent a size and overflow-hidden). */
export const TileArt = ({ i = 0, look = 3, className = "" }) => {
  const Art = look === 1 ? Colour : MiniUI;
  return (
    <svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={`absolute inset-0 w-full h-full ${className}`}>
      <Art i={i} />
    </svg>
  );
};

/* ------------------------------------------------------------------ */
/* Loader: wordmark split by a black box counting to 100%, then the    */
/* box opens up to fill the screen. Plays once per browser.            */
/* ------------------------------------------------------------------ */
const INTRO_KEY = "kd-intro-played";
let introPlayed = false;
export const introAlreadyPlayed = () => {
  if (introPlayed) return true;
  try {
    return localStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return false;
  }
};
export const markIntroPlayed = () => {
  introPlayed = true;
  try {
    localStorage.setItem(INTRO_KEY, "1");
  } catch {
    /* storage blocked: the in-memory flag still works */
  }
};

export const Loader = ({ onDone }) => {
  const [pct, setPct] = useState(0);
  const [img, setImg] = useState(0);
  const [phase, setPhase] = useState("count"); // count -> open -> gone

  useEffect(() => {
    document.body.style.overflow = "hidden";
    window.__lenis?.stop?.();
    const counter = animate(0, 100, {
      duration: 1.8,
      ease: [0.65, 0, 0.35, 1],
      onUpdate: (v) => setPct(Math.round(v)),
      onComplete: () => setPhase("open"),
    });
    const flicker = setInterval(() => setImg((n) => (n + 1) % 3), 260);
    return () => {
      counter.stop();
      clearInterval(flicker);
      document.body.style.overflow = "";
      window.__lenis?.start?.();
    };
  }, []);

  useEffect(() => {
    if (phase !== "open") return undefined;
    const t = setTimeout(() => {
      document.body.style.overflow = "";
      window.__lenis?.start?.();
      setPhase("gone");
      onDone();
    }, 900);
    return () => clearTimeout(t);
  }, [phase, onDone]);

  return (
    <AnimatePresence>
      {phase !== "gone" && (
        <motion.div key="loader" exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="fixed inset-0 z-[100] flex items-center justify-center bg-white" aria-hidden="true">
          <motion.div
            animate={phase === "open" ? { opacity: 0 } : { opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="flex items-center gap-[0.12em] font-bold tracking-[-0.04em] text-neutral-900 text-[clamp(2.5rem,7vw,6.5rem)] leading-none"
          >
            <span>bill</span>
            <span className="relative inline-block w-[2.6em] h-[0.9em]" />
            <span>
              ai<span className="text-blue-600">.</span>
            </span>
          </motion.div>

          <motion.div
            initial={{ width: "clamp(9rem,18vw,17rem)", height: "clamp(3.2rem,6.2vw,5.9rem)", borderRadius: 6 }}
            animate={phase === "open" ? { width: "100vw", height: "100vh", borderRadius: 0 } : {}}
            transition={{ duration: 0.85, ease: EASE }}
            className="absolute overflow-hidden bg-black"
          >
            <TileArt i={img} look={1} className="opacity-60" />
            <motion.span
              animate={phase === "open" ? { opacity: 0 } : { opacity: 1 }}
              className="absolute inset-0 flex items-center justify-center text-white text-lg sm:text-xl font-medium tabular-nums"
            >
              {pct}%
            </motion.span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ------------------------------------------------------------------ */
/* Headline: words fade up one by one, then picture tiles open and     */
/* close between words (~2.6s per change). "*word" = accent colour.    */
/* ------------------------------------------------------------------ */
const useCyclingTiles = (play, reduce, lines, start) => {
  const gapsKey = lines.map((l) => l.length).join(",");
  const [tiles, setTiles] = useState([]);
  useEffect(() => {
    if (!play) return undefined;
    const GAPS = gapsKey.split(",").flatMap((len, l) => Array.from({ length: Number(len) - 1 }, (_, w) => `${l}-${w}`));
    setTiles(start);
    if (reduce) return undefined;
    let n = start.length;
    const t = setInterval(() => {
      setTiles((cur) => {
        const used = new Set(cur.map((c) => c.gap));
        const busyLines = new Set(cur.slice(1).map((c) => c.gap.split("-")[0]));
        const free = GAPS.filter((g) => !used.has(g) && !busyLines.has(g.split("-")[0]));
        if (!free.length) return cur;
        const gap = free[(n * 7) % free.length];
        n += 1;
        return [...cur.slice(1), { gap, img: n % 3 }];
      });
    }, 2600);
    return () => clearInterval(t);
  }, [play, reduce, gapsKey, start]);
  return tiles;
};

const Tile = ({ i }) => (
  <motion.span
    initial={{ width: 0, opacity: 0 }}
    animate={{ width: "2.09em", opacity: 1 }}
    exit={{ width: 0, opacity: 0 }}
    transition={{ duration: 0.8, ease: EASE }}
    className="relative inline-block h-[1.12em] align-[-0.22em] overflow-hidden rounded-[0.1em]"
  >
    <motion.span initial={{ scale: 1.5 }} animate={{ scale: 1 }} transition={{ duration: 1.1, ease: EASE }} className="absolute inset-0">
      <TileArt i={i} />
    </motion.span>
  </motion.span>
);

const DEFAULT_START = [{ gap: "0-1", img: 0 }, { gap: "1-2", img: 1 }];

export const Headline = ({ play, lines, start = DEFAULT_START, as: Tag = "h1", className = "" }) => {
  const reduce = useReducedMotion();
  const tiles = useCyclingTiles(play, reduce, lines, start);
  let w = 0;
  return (
    <Tag className={`font-medium tracking-normal leading-[1.15] text-neutral-900 text-[clamp(2rem,4.56vw,5rem)] max-lg:text-[clamp(1.9rem,9.4vw,3rem)] ${className}`}>
      {lines.map((line, l) => (
        <span key={l} className="block lg:whitespace-nowrap">
          {line.map((word, i) => {
            const d = 0.07 * w++;
            const tile = tiles.find((t) => t.gap === `${l}-${i}`);
            return (
              <span key={`${word}-${i}`}>
                <motion.span
                  initial={{ opacity: 0, y: "0.35em", filter: "blur(8px)" }}
                  animate={play ? { opacity: 1, y: 0, filter: "blur(0px)" } : {}}
                  transition={{ duration: 0.7, delay: d, ease: EASE_OUT }}
                  className={`inline-block ${word.startsWith("*") ? "text-blue-600" : ""}`}
                >
                  {word.replace("*", "")}
                </motion.span>
                {i < line.length - 1 && (
                  <>
                    {" "}
                    <span className="max-lg:hidden">
                      <AnimatePresence>{tile && <Tile key={`${tile.gap}-${tile.img}`} i={tile.img} />}</AnimatePresence>
                    </span>
                    {tile && <span className="max-lg:hidden"> </span>}
                  </>
                )}
              </span>
            );
          })}
        </span>
      ))}
    </Tag>
  );
};

/* ------------------------------------------------------------------ */
/* Statement on a 3D drum: a line flattens and turns dark at the       */
/* viewport centre and tilts up to 62deg away from it.                 */
/* ------------------------------------------------------------------ */
const CAP = 0.74;
const drum = (d, vh) => {
  const k = vh / 730;
  const x = Math.min(Math.abs(d) / vh, 2);
  const t = Math.min(x / CAP, 1);
  const angle = 62 * (1 - Math.pow(1 - t, 1.4));
  const a = angle / 62;
  const beyond = Math.max(0, Math.abs(d) - CAP * vh);
  const below = d > 0;
  const y = below ? -140 * k * Math.pow(a, 4) - beyond * 0.9 : 82 * k * Math.pow(a, 2.2) + beyond * 0.5;
  const shade = Math.min(Math.max((x - 0.13) / 0.28, 0), 1);
  return { rotateX: below ? -angle : angle, y, z: -222 * k * Math.pow(a, 1.7), shade };
};
const mix = (s) => {
  const v = Math.round(10 + (176 - 10) * s);
  return `rgb(${v},${v},${v})`;
};

const StatementLine = ({ parts, scrollY }) => {
  const ref = useRef(null);
  const [center, setCenter] = useState(0);
  useEffect(() => {
    const measure = () => {
      if (!ref.current) return;
      const r = ref.current.getBoundingClientRect();
      setCenter(r.top + window.scrollY + r.height / 2);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);
  const d = (v) => center - (v + window.innerHeight / 2);
  const rotateX = useTransform(scrollY, (v) => drum(d(v), window.innerHeight).rotateX);
  const y = useTransform(scrollY, (v) => drum(d(v), window.innerHeight).y);
  const z = useTransform(scrollY, (v) => drum(d(v), window.innerHeight).z);
  const color = useTransform(scrollY, (v) => mix(drum(d(v), window.innerHeight).shade));

  return (
    <span ref={ref} className="block" style={{ transformStyle: "preserve-3d" }}>
      <motion.span style={{ rotateX, y, z, color }} className="flex items-center justify-center gap-[0.22em] whitespace-nowrap will-change-transform">
        {parts.map((p, i) =>
          typeof p === "object" ? (
            <span key={i} className="relative block shrink-0 w-[1.08em] h-[0.82em] rounded-[0.2em] overflow-hidden">
              <TileArt i={p.img} />
            </span>
          ) : (
            <span key={i}>{p}</span>
          ),
        )}
      </motion.span>
    </span>
  );
};

export const Statement = ({ lines }) => {
  const { scrollY } = useScroll();
  return (
    <section className="pt-[11.5vw] px-[5vw] max-lg:px-3 pb-[5.75vw] max-lg:pt-20 max-lg:pb-24 overflow-hidden">
      <h2
        style={{ perspective: 1200, transformStyle: "preserve-3d" }}
        className="mx-auto text-center font-medium tracking-[-0.03em] leading-[1.08] text-[7.3vw] max-lg:text-[8.2vw] max-lg:leading-[1.2]"
      >
        {lines.map((parts, i) => (
          <StatementLine key={i} parts={parts} scrollY={scrollY} />
        ))}
      </h2>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Tickers                                                             */
/* ------------------------------------------------------------------ */
export const MarqueeKeyframes = () => <style>{"@keyframes kd-marquee{to{transform:translateX(-50%)}}"}</style>;

export const Ticker = ({ text, className = "", speed = 40 }) => (
  <div className={`overflow-hidden ${className}`} aria-hidden="true">
    <div className="flex w-max motion-safe:animate-[kd-marquee_var(--d)_linear_infinite]" style={{ "--d": `${speed}s` }}>
      {[0, 1].map((k) => (
        <span key={k} className="whitespace-nowrap pr-[3vw]">
          {(text + String.fromCharCode(0x2003)).repeat(3)}
        </span>
      ))}
    </div>
  </div>
);

/** Endless strip of names split by thin dividers. */
export const NameStrip = ({ items, speed = 28 }) => (
  <div className="relative w-full overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
    <div className="flex w-max motion-safe:animate-[kd-marquee_var(--d)_linear_infinite]" style={{ "--d": `${speed}s` }}>
      {[0, 1].map((copy) => (
        <ul key={copy} className="flex items-center" aria-hidden={copy === 1}>
          {items.map((name) => (
            <li key={name} className="flex items-center">
              <span className="px-8 sm:px-12 text-lg sm:text-2xl font-bold tracking-tight text-neutral-400 whitespace-nowrap">{name}</span>
              <span className="h-8 w-px bg-neutral-200" />
            </li>
          ))}
        </ul>
      ))}
    </div>
  </div>
);

/** Tilted line that slides sideways with scroll. */
export const ScrollTicker = ({ lead, accent }) => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const x = useTransform(scrollYProgress, [0, 1], ["10%", "-70%"]);
  return (
    <section ref={ref} className="relative h-[240vh] max-lg:h-[140vh]">
      <div className="sticky top-0 h-screen flex items-center overflow-hidden">
        <motion.p style={{ x, rotate: -3.5 }} className="whitespace-nowrap text-[6vw] max-lg:text-[15vw] font-medium tracking-[-0.03em] text-neutral-900">
          {lead} <span className="text-blue-600">{accent}</span>
        </motion.p>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Headings                                                            */
/* ------------------------------------------------------------------ */
/** Heading revealed letter by letter from 12% opacity. */
export const CharHeading = ({ lines, className = "", as = "h2" }) => {
  const Tag = motion[as];
  return (
    <Tag initial="hide" whileInView="show" viewport={{ once: true, amount: 0.6 }} className={className}>
      {lines.map((line, li) => (
        <span key={line} className="block">
          {[...line].map((ch, ci) => (
            <motion.span
              key={ci}
              variants={{ hide: { opacity: 0.12 }, show: { opacity: 1 } }}
              transition={{ duration: 0.4, delay: (li * line.length + ci) * 0.025 }}
              className="inline-block whitespace-pre"
            >
              {ch}
            </motion.span>
          ))}
        </span>
      ))}
    </Tag>
  );
};

/** Lines slide up from behind a mask. "*text" marks the accent part. */
export const LineHeading = ({ lines, className = "", as = "h2", inView = true, delay = 0.1 }) => {
  const Tag = as;
  const reveal = inView ? { whileInView: { y: 0 }, viewport: { once: true, amount: 0.5 } } : { animate: { y: 0 } };
  return (
    <Tag className={className}>
      {lines.map((line, i) => (
        <span key={line} className="block overflow-hidden pb-[0.08em]">
          <motion.span className="block" initial={{ y: "110%" }} {...reveal} transition={{ duration: 1, delay: delay + i * 0.12, ease: EASE_OUT }}>
            {line.split("*").map((part, k) => (k % 2 ? <span key={k} className="text-blue-600">{part}</span> : part))}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
};

/** Fade-and-rise when scrolled into view. */
export const Reveal = ({ children, delay = 0, y = 60, className = "", as = "div", amount = 0.25 }) => {
  const Tag = motion[as];
  return (
    <Tag initial={{ y, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true, amount }} transition={{ duration: 0.8, delay, ease: EASE_OUT }} className={className}>
      {children}
    </Tag>
  );
};

/** Small uppercase label with a blue dot. */
export const Eyebrow = ({ children, className = "" }) => (
  <motion.p
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.6 }}
    className={`inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500 ${className}`}
  >
    <span className="w-2 h-2 rounded-full bg-blue-600" />
    {children}
  </motion.p>
);

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */
export const PillLink = ({ to, children, variant = "solid", className = "" }) => {
  const cls =
    variant === "solid"
      ? "bg-blue-600 border-blue-600 text-white hover:bg-blue-700"
      : "border-neutral-900/90 text-neutral-900 hover:bg-neutral-900 hover:text-white";
  return (
    <Link to={to} className={`inline-flex items-center justify-center h-[56px] sm:h-[62.8px] px-10 sm:px-12 rounded-full border text-base sm:text-lg font-normal transition-colors ${cls} ${className}`}>
      {children}
    </Link>
  );
};

/* ------------------------------------------------------------------ */
/* Closing banner: blue card half over the dark footer, round button   */
/* ------------------------------------------------------------------ */
export const ClosingBanner = ({ title = ["Start Billing", "Smarter Today"], text, button = ["Create Free", "Account"], to = "/signup" }) => (
  <section className="relative z-10 px-[3.9vw] pb-[4.56vw] max-lg:pb-16 bg-[linear-gradient(to_bottom,transparent_55%,#0a0a0a_55%)]">
    <motion.div
      initial={{ y: 60, opacity: 0 }}
      whileInView={{ y: 0, opacity: 1 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ duration: 0.8 }}
      className="relative rounded-[2vw] max-lg:rounded-3xl bg-blue-600 px-6 pt-[4.9vw] pb-[11vw] max-lg:pt-14 max-lg:pb-24 text-center text-white"
    >
      <h2 className="text-[3.5vw] max-lg:text-[clamp(2rem,9.2vw,3.75rem)] font-medium leading-[1.08] tracking-[-0.03em]">
        {title[0]}
        {title[1] && (
          <>
            <br />
            {title[1]}
          </>
        )}
      </h2>
      <p className="mt-[2.4vw] max-lg:mt-4 mx-auto max-w-[52vw] max-lg:max-w-none text-[length:max(1.17vw,14.7px)] max-lg:text-sm leading-[1.5] text-blue-50">
        {text || "Create GST invoices, share payment links and see every rupee in one clean dashboard. Free to start, no setup cost."}
      </p>
      <Link
        to={to}
        className="absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 w-[14.3vw] h-[14.3vw] min-w-28 min-h-28 rounded-full bg-white text-neutral-950 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.5)] flex flex-col items-center justify-center text-[length:max(1.43vw,18px)] max-lg:text-sm font-medium leading-tight hover:scale-105 transition-transform"
      >
        {button[0]}
        <br />
        {button[1]}
      </Link>
    </motion.div>
  </section>
);
