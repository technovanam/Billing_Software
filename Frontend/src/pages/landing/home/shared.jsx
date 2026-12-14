/**
 * Shared look-and-feel for the Bill AI home page: "ledger paper" grid
 * backgrounds, navy dark sections, headings with a blue marker sweep, and
 * number helpers (rupee format, springy counters, odometer digits).
 */
import { useEffect, useRef, useState } from "react";
import { motion, useInView, useSpring, useTransform } from "framer-motion";

export const NAVY = "#0b1220";
export const EASE = [0.22, 1, 0.36, 1];

export const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
export const span = (v, a, b) => clamp01((v - a) / (b - a));

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rupees = (n, decimals = false) => `₹${(decimals ? inr2 : inr).format(n)}`;

export const WRAP = "w-full max-w-[1320px] mx-auto px-5 sm:px-8";

/** Small dot label above a heading. */
export function Kicker({ children, dark = false }) {
  return (
    <motion.p
      initial={{ opacity: 0, x: -12 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, ease: EASE }}
      className={`inline-flex items-center gap-2 text-[13px] font-semibold tracking-wide ${dark ? "text-blue-300" : "text-blue-600"}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dark ? "bg-blue-400" : "bg-blue-600"}`} />
      {children}
    </motion.p>
  );
}

/** Text with a blue marker that sweeps behind it when scrolled into view. */
export function Marker({ children, dark = false, delay = 0.35 }) {
  return (
    <motion.span
      initial={{ backgroundSize: "0% 42%" }}
      whileInView={{ backgroundSize: "100% 42%" }}
      viewport={{ once: true, amount: 0.8 }}
      transition={{ duration: 0.9, delay, ease: EASE }}
      className={`bg-no-repeat bg-[position:0_88%] px-1 -mx-1 ${
        dark ? "bg-[linear-gradient(#2563eb,#2563eb)]" : "bg-[linear-gradient(#bfdbfe,#bfdbfe)]"
      }`}
    >
      {children}
    </motion.span>
  );
}

/** Section heading: words rise in one by one. Wrap a word in *stars* for the marker. */
export function Heading({ text, dark = false, className = "", as = "h2", center = false }) {
  const Tag = motion[as];
  const words = text.split(" ");
  return (
    <Tag
      initial="hide"
      whileInView="show"
      viewport={{ once: true, amount: 0.6 }}
      className={`font-semibold tracking-[-0.035em] leading-[1.05] text-[clamp(2.1rem,4.2vw,3.9rem)] ${dark ? "text-white" : "text-slate-900"} ${
        center ? "text-center" : ""
      } ${className}`}
    >
      {words.map((w, i) => {
        const marked = w.startsWith("*");
        const clean = w.replace(/\*/g, "");
        return (
          <span key={i} className="inline-block overflow-hidden align-bottom pb-[0.08em]">
            <motion.span
              className="inline-block"
              variants={{ hide: { y: "105%", rotate: 4 }, show: { y: 0, rotate: 0 } }}
              transition={{ duration: 0.75, delay: i * 0.05, ease: EASE }}
            >
              {marked ? <Marker dark={dark}>{clean}</Marker> : clean}
              {i < words.length - 1 ? " " : ""}
            </motion.span>
          </span>
        );
      })}
    </Tag>
  );
}

export function Lead({ children, dark = false, className = "" }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.7, delay: 0.2, ease: EASE }}
      className={`text-base sm:text-lg leading-relaxed ${dark ? "text-slate-400" : "text-slate-600"} ${className}`}
    >
      {children}
    </motion.p>
  );
}

/** Number that springs to its value. */
export function Counter({ value, format = (n) => inr.format(Math.round(n)), className = "" }) {
  const spring = useSpring(0, { stiffness: 90, damping: 22 });
  const text = useTransform(spring, (v) => format(v));
  useEffect(() => {
    spring.set(value);
  }, [spring, value]);
  return <motion.span className={`tabular-nums ${className}`}>{text}</motion.span>;
}

/** Petrol-pump style rolling digits; non-digits are shown as they are. */
export function Odometer({ value, play = true, className = "", delay = 0 }) {
  return (
    <span className={`inline-flex tabular-nums leading-none ${className}`} aria-label={value}>
      {[...value].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="relative inline-block h-[1em] overflow-hidden" aria-hidden="true">
            <motion.span
              className="flex flex-col"
              initial={{ y: 0 }}
              animate={play ? { y: `-${Number(ch) + 10}em` } : {}}
              transition={{ duration: 2.2, delay: delay + i * 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              {[...Array(20)].map((_, d) => (
                <span key={d} className="h-[1em] leading-none">
                  {d % 10}
                </span>
              ))}
            </motion.span>
          </span>
        ) : (
          <span key={i} aria-hidden="true">
            {ch}
          </span>
        ),
      )}
    </span>
  );
}

/** Phones and portrait tablets (below Tailwind's lg). */
export function useIsMobile() {
  const query = "(max-width: 1023.98px)";
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return mobile;
}

/** True once the element has been on screen. */
export function useSeen(amount = 0.4) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, amount });
  return [ref, seen];
}

/** Types a string out character by character while `play` is true. */
export function useTyped(text, play, speed = 28) {
  const [out, setOut] = useState("");
  useEffect(() => {
    if (!play) {
      setOut("");
      return undefined;
    }
    let i = 0;
    setOut("");
    const t = setInterval(() => {
      i += 1;
      setOut(text.slice(0, i));
      if (i >= text.length) clearInterval(t);
    }, speed);
    return () => clearInterval(t);
  }, [text, play, speed]);
  return out;
}

/** Indian-system amount in words, e.g. 118000 -> "One Lakh Eighteen Thousand". */
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const three = (n) => {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? two(r) : ""].filter(Boolean).join(" ");
};
export function amountInWords(num) {
  let n = Math.floor(num);
  if (n === 0) return "Zero";
  const parts = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1e3);
  n %= 1e3;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (n) parts.push(three(n));
  return parts.join(" ");
}
