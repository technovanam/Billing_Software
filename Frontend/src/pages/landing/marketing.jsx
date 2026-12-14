// Shared building blocks for the public marketing pages: header, footer,
// page hero and the small card helpers used across them. Header, footer and
// hero follow the Techno Vanam site's layout and motion, in Bill AI blue.
import { useState, useEffect, useRef } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowUpRight, ArrowUp, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence, useScroll, useSpring, useMotionValueEvent } from "framer-motion";
import { EASE_OUT, LineHeading, MarqueeKeyframes, ClosingBanner } from "./motion/kit";

export const LOGO_ICON = "/Icon@4x-8.png";

// Wide container used by every marketing section, header and footer
export const CONTAINER = "w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10";

// Smooth-scroll to a section using Lenis (falls back to native scroll)
export function scrollTo(id) {
  const lenis = window.__lenis;
  const el = document.querySelector(id);
  if (!el) return;
  if (lenis) {
    // Page height changes between routes; refresh Lenis' cached scroll limit first
    lenis.resize?.();
    lenis.scrollTo(el, { offset: -64, duration: 1.4 });
  } else {
    el.scrollIntoView({ behavior: "smooth" });
  }
}

export function scrollToTop() {
  const lenis = window.__lenis;
  if (lenis) lenis.scrollTo(0, { duration: 1.4 });
  else window.scrollTo({ top: 0, behavior: "smooth" });
}

// Scrolls to the URL's #hash once the page has rendered (e.g. /#faq from another page)
export function useHashScroll() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return undefined;
    const t = setTimeout(() => scrollTo(hash), 250);
    return () => clearTimeout(t);
  }, [hash]);
}

// Tinted icon chips, matching the cards in the admin dashboards
export const TONES = {
  blue: "bg-blue-100 text-blue-600",
  green: "bg-green-100 text-green-600",
  purple: "bg-purple-100 text-purple-600",
  indigo: "bg-indigo-100 text-indigo-600",
  orange: "bg-orange-100 text-orange-600",
  rose: "bg-rose-100 text-rose-600",
  amber: "bg-amber-100 text-amber-600",
  emerald: "bg-emerald-100 text-emerald-600",
  sky: "bg-sky-100 text-sky-600",
  slate: "bg-slate-100 text-slate-600",
};

export function IconChip({ icon: Icon, tone = "blue", size = "md" }) {
  const box = size === "sm" ? "w-8 h-8 rounded-lg" : size === "lg" ? "w-12 h-12 rounded-xl" : "w-10 h-10 rounded-xl";
  const glyph = size === "sm" ? "w-4 h-4" : size === "lg" ? "w-6 h-6" : "w-5 h-5";
  return (
    <div className={`${box} ${TONES[tone]} flex items-center justify-center flex-shrink-0`}>
      <Icon className={glyph} />
    </div>
  );
}

export function Badge({ children, icon: Icon }) {
  return (
    <span className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-100 text-xs font-semibold px-3 py-1 rounded-full">
      {Icon && <Icon className="w-3.5 h-3.5" />}
      {children}
    </span>
  );
}

// Centred section heading: dot label, lines that slide up, fading lead text
export function SectionHeader({ badge, title, desc }) {
  return (
    <div className="text-center mb-14">
      {badge && (
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500 mb-4"
        >
          <span className="w-2 h-2 rounded-full bg-blue-600" />
          {badge}
        </motion.p>
      )}
      <LineHeading lines={[title]} className="text-[clamp(2rem,3.6vw,3.6rem)] font-medium leading-[1.08] tracking-[-0.03em] text-neutral-900" />
      {desc && (
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, delay: 0.25, ease: EASE_OUT }}
          className="mt-5 text-base sm:text-lg text-neutral-600 max-w-2xl mx-auto"
        >
          {desc}
        </motion.p>
      )}
    </div>
  );
}

export function Brand({ dark = false }) {
  return (
    <div className="flex items-center gap-2.5 flex-shrink-0">
      <img src={LOGO_ICON} alt="Bill AI logo" className="h-9 w-auto object-contain" />
      <div className="leading-tight">
        <span className={`block text-base font-bold ${dark ? "text-white" : "text-gray-900"}`}>Bill AI</span>
        <span className={`block text-[10px] font-semibold uppercase tracking-widest -mt-0.5 ${dark ? "text-blue-400" : "text-blue-600"}`}>
          GST Billing
        </span>
      </div>
    </div>
  );
}

/* ─── Page hero ──────────────────────────────────────────────────────────── */

const STAT_TONES = ["bg-white text-neutral-900 border border-neutral-200", "bg-blue-600 text-white", "bg-neutral-950 text-white", "bg-blue-50 text-neutral-900 border border-blue-100"];

// Hero at the top of each inner marketing page: one full screen, a dot label,
// headline lines sliding up from a mask, then the lead, actions and an
// optional `visual`. Optional `stats` roll up as cards along the bottom.
export function PageHero({ badge, title, highlight, desc, children, visual, stats }) {
  const lines = highlight ? [title, `*${highlight}*`] : [title];
  const text = (
    <>
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"
      >
        <span className="w-2 h-2 rounded-full bg-blue-600" />
        {badge}
      </motion.p>
      <LineHeading
        as="h1"
        inView={false}
        lines={lines}
        className={`mt-5 font-medium leading-[1.02] tracking-[-0.04em] text-neutral-900 ${
          visual ? "text-[clamp(2.4rem,3.9vw,4.4rem)]" : "text-[clamp(2.6rem,4.6vw,5.4rem)] max-w-5xl mx-auto"
        }`}
      />
      <motion.p
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.45, ease: EASE_OUT }}
        className={`mt-6 text-base sm:text-[19px] sm:leading-[1.45] text-neutral-600 ${visual ? "max-w-xl mx-auto lg:mx-0" : "max-w-2xl mx-auto"}`}
      >
        {desc}
      </motion.p>
      {children && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.6, ease: EASE_OUT }}>
          {children}
        </motion.div>
      )}
    </>
  );

  return (
    <section className="relative min-h-screen flex flex-col bg-white pt-32 lg:pt-36 overflow-hidden">
      <div className="relative flex-1 flex items-center">
        <div className={`${CONTAINER} pb-12`}>
          {visual ? (
            <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
              <div className="text-center lg:text-left">{text}</div>
              <motion.div initial={{ opacity: 0, y: 60, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1, delay: 0.35, ease: EASE_OUT }}>
                {visual}
              </motion.div>
            </div>
          ) : (
            <div className="text-center">{text}</div>
          )}
        </div>
      </div>

      {stats && (
        <div className={`relative ${CONTAINER} pb-10`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {stats.map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.7 + i * 0.08, ease: EASE_OUT }}
                className={`rounded-[20px] p-4 sm:p-5 flex flex-col ${STAT_TONES[i % STAT_TONES.length]}`}
              >
                <span className="text-2xl sm:text-4xl font-medium tracking-[-0.04em] leading-none">{s.value}</span>
                <span className="mt-4 pt-3 border-t border-current/15 text-xs sm:text-sm opacity-75">{s.label}</span>
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// Primary + secondary call-to-action pills used in page heroes
export function HeroActions({ primary = { label: "Try the live demo", to: "/signin" }, secondary, center = false }) {
  return (
    <div className={`flex flex-col sm:flex-row flex-wrap gap-4 mt-10 ${center ? "justify-center" : "justify-center lg:justify-start"}`}>
      <Link
        to={primary.to}
        className="inline-flex items-center justify-center h-[56px] px-10 rounded-full bg-blue-600 border border-blue-600 text-white text-base sm:text-lg hover:bg-blue-700 transition-colors"
      >
        {primary.label}
      </Link>
      {secondary && (
        <Link
          to={secondary.to}
          className="inline-flex items-center justify-center h-[56px] px-10 rounded-full border border-neutral-900/90 text-neutral-900 text-base sm:text-lg hover:bg-neutral-900 hover:text-white transition-colors"
        >
          {secondary.label}
        </Link>
      )}
    </div>
  );
}

// Row of reassurance points
export function TrustRow({ items, center = false }) {
  return (
    <ul className={`flex flex-wrap gap-x-6 gap-y-2 mt-7 ${center ? "justify-center" : "justify-center lg:justify-start"}`}>
      {items.map((t) => (
        <li key={t} className="flex items-center gap-1.5 text-sm text-neutral-600">
          <CheckCircle2 className="w-4 h-4 text-blue-600" />
          {t}
        </li>
      ))}
    </ul>
  );
}

// Blue closing card that sits half over the dark footer
export function CtaBand({ title, desc, primary = { label: "Try the live demo", to: "/signin" }, secondary }) {
  const words = primary.label.split(" ");
  const half = Math.ceil(words.length / 2);
  return (
    <>
      <ClosingBanner
        title={[title, ""]}
        text={
          <>
            {desc}
            {secondary && (
              <>
                {" "}
                <Link to={secondary.to} className="underline underline-offset-4 decoration-white/60 hover:decoration-white">
                  {secondary.label}
                </Link>
              </>
            )}
          </>
        }
        button={[words.slice(0, half).join(" "), words.slice(half).join(" ")]}
        to={primary.to}
      />
    </>
  );
}

/* ─── Header ─────────────────────────────────────────────────────────────── */

export const NAV_LINKS = [
  { label: "Home", to: "/" },
  { label: "Features", to: "/features" },
  { label: "Solutions", to: "/solutions" },
  { label: "Contact", to: "/contact" },
  { label: "Sign In", to: "/signin" },
];

// Fixed bar with the wordmark and a ring CTA; it hides on scroll down and
// returns on scroll up. The round blue menu button sits bottom-left, shows
// scroll progress on its ring and opens a dark panel with the page links.
export function Navbar({ dark = false }) {
  const { pathname, hash } = useLocation();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [atFooter, setAtFooter] = useState(false);
  const menuRef = useRef(null);
  // On a dark page the bar keeps white text and turns dark when solid
  const light = dark;
  const lastY = useRef(0);
  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  useMotionValueEvent(scrollY, "change", (y) => {
    setSolid(y > 80);
    const delta = y - lastY.current;
    if (y < 120) setHidden(false);
    else if (delta > 6) setHidden(true);
    else if (delta < -6) setHidden(false);
    if (Math.abs(delta) > 6 || y < 120) lastY.current = y;
  });

  useEffect(() => setOpen(false), [pathname, hash]);

  // Hide the floating menu once the footer is in view
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer) return undefined;
    const io = new IntersectionObserver(([entry]) => {
      setAtFooter(entry.isIntersecting);
      if (entry.isIntersecting) setOpen(false);
    });
    io.observe(footer);
    return () => io.disconnect();
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !menuRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [open]);

  // Same-page hash links scroll instead of re-navigating
  const handleLink = (e, to) => {
    const [path, anchor] = to.split("#");
    if (anchor && (path || "/") === pathname) {
      e.preventDefault();
      setOpen(false);
      scrollTo(`#${anchor}`);
    } else if (to === pathname) {
      e.preventDefault();
      setOpen(false);
      scrollToTop();
    }
  };

  return (
    <>
      <motion.header
        animate={{ y: hidden ? -129 : 0, opacity: hidden ? 0 : 1 }}
        transition={{ duration: 0.45, ease: EASE_OUT }}
        className={`fixed top-0 inset-x-0 z-50 px-[54px] max-md:px-5 pointer-events-none transition-[padding,background-color,box-shadow] duration-500 ${
          solid ? `py-3 backdrop-blur-md ${dark ? "bg-[#05070d]/85 shadow-[0_1px_0_rgba(255,255,255,0.06)]" : "bg-white/90 shadow-[0_1px_0_rgba(0,0,0,0.06)]"}` : "pt-[34px] max-md:pt-4"
        }`}
      >
        <div className="flex items-center justify-between h-[54px]">
          <Link
            to="/"
            onClick={(e) => handleLink(e, "/")}
            aria-label="Bill AI home"
            className={`pointer-events-auto flex items-center gap-[10px] text-[26px] max-md:text-[22px] font-medium tracking-[-0.03em] leading-none transition-colors duration-500 ${light ? "text-white" : "text-neutral-900"}`}
          >
            <img src={LOGO_ICON} alt="" className="h-[32px] max-md:h-[28px] w-auto" />
            <span>
              Bill AI<span className="text-blue-600">.</span>
            </span>
          </Link>

          <div className="pointer-events-auto flex items-center gap-6">
            <Link to="/signin" className={`hidden md:inline text-[15px] font-medium hover:text-blue-600 transition-colors ${light ? "text-white" : "text-neutral-900"}`}>
              Sign In
            </Link>
            <Link to="/signup" className={`group flex items-center gap-[14px] text-[15px] font-medium transition-colors ${light ? "text-white" : "text-neutral-900"}`}>
              <span className="hidden sm:inline">Get Started</span>
              <span className={`relative w-[54px] h-[54px] rounded-full border-[1.6px] ${light ? "border-white" : "border-neutral-900"} overflow-hidden flex items-center justify-center transition-colors duration-300 group-hover:border-blue-600 group-hover:text-white`}>
                <span className="absolute inset-0 rounded-full bg-blue-600 scale-0 translate-y-1/2 group-hover:scale-100 group-hover:translate-y-0 transition-transform duration-500 ease-out" />
                <ArrowUpRight size={22} strokeWidth={1.75} className="relative transition-transform duration-300 group-hover:rotate-45" />
              </span>
            </Link>
          </div>
        </div>
      </motion.header>

      <div
        ref={menuRef}
        aria-hidden={atFooter}
        className={`fixed left-[32px] bottom-[32px] max-md:left-4 max-md:bottom-4 z-[60] transition-all duration-500 ${
          atFooter ? "opacity-0 scale-50 pointer-events-none" : "opacity-100 scale-100"
        }`}
      >
        <AnimatePresence>
          {open && (
            <motion.nav
              aria-label="Main"
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.4 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              style={{ transformOrigin: "36px calc(100% - 36px)" }}
              className="absolute left-0 bottom-0 w-[400px] max-w-[calc(100vw-2rem)] rounded-[38px] bg-[#131313] border border-white/10 pt-[38px] px-[40px] pb-[118px] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.35)]"
            >
              <ul className="flex flex-col gap-[2px]">
                {NAV_LINKS.map((item, i) => (
                  <motion.li key={item.to} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.04, duration: 0.4 }}>
                    <NavLink
                      to={item.to}
                      end
                      onClick={(e) => handleLink(e, item.to)}
                      className={() =>
                        `block py-[7px] text-[32px] max-md:text-[26px] font-medium leading-[1.25] tracking-[-0.02em] transition-colors ${
                          !item.to.includes("#") && pathname === item.to ? "text-blue-500" : "text-white hover:text-blue-400"
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                  </motion.li>
                ))}
              </ul>
            </motion.nav>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          className="relative w-[72px] h-[72px] rounded-full flex items-center justify-center bg-blue-600 shadow-[0_10px_30px_-8px_rgba(37,99,235,0.6)] transition-colors duration-300 cursor-pointer"
        >
          {!open && (
            <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90" aria-hidden="true">
              <circle cx="36" cy="36" r="32" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.6" />
              <motion.circle cx="36" cy="36" r="32" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" style={{ pathLength: progress }} />
            </svg>
          )}
          <span className="relative block w-5 h-2" aria-hidden="true">
            <span
              className={`absolute left-1/2 -translate-x-1/2 h-[2px] rounded-[1px] bg-white transition-all duration-300 ${
                open ? "w-4 top-1/2 -translate-y-1/2 rotate-45" : "w-5 top-0"
              }`}
            />
            <span
              className={`absolute left-1/2 -translate-x-1/2 h-[2px] rounded-[1px] bg-white transition-all duration-300 ${
                open ? "w-4 top-1/2 -translate-y-1/2 -rotate-45" : "w-5 bottom-0"
              }`}
            />
          </span>
        </button>
      </div>
    </>
  );
}

/* ─── Footer ─────────────────────────────────────────────────────────────── */

const FOOTER_COLUMNS = [
  [
    { label: "Features", to: "/features" },
    { label: "Solutions", to: "/solutions" },
    { label: "Contact", to: "/contact" },
  ],
  [
    { label: "Modules", to: "/#modules" },
    { label: "AI Assistant", to: "/#ai-assistant" },
    { label: "How It Works", to: "/#how-it-works" },
    { label: "FAQ", to: "/#faq" },
  ],
  [
    { label: "Sign In", to: "/signin" },
    { label: "Live Demo", to: "/signin" },
    { label: "Request Access", to: "/signup" },
  ],
  [
    { label: "Privacy Policy", to: "/privacy" },
    { label: "Terms & Conditions", to: "/terms" },
    { label: "Refund Policy", to: "/refund-policy" },
  ],
];

const footLink = "text-[length:max(1.1vw,13.9px)] max-lg:text-base leading-[1.3] text-white hover:text-blue-400 transition-colors";

// With `curtain`, the footer sits fixed behind the page and is uncovered as
// the last section scrolls away (clip-path keeps it hidden until then).
function FooterShell({ curtain, children }) {
  const inner = useRef(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    if (!curtain || !inner.current) return undefined;
    const ro = new ResizeObserver(([e]) => setH(e.contentRect.height));
    ro.observe(inner.current);
    return () => ro.disconnect();
  }, [curtain]);
  if (!curtain) return <footer className="bg-neutral-950 text-white">{children}</footer>;
  return (
    <footer className="relative" style={{ height: h, clipPath: "polygon(0 0, 100% 0, 100% 100%, 0 100%)" }}>
      <div ref={inner} className="fixed bottom-0 inset-x-0 bg-neutral-950 text-white">
        {children}
      </div>
    </footer>
  );
}

export function Footer({ curtain = false }) {
  const { pathname } = useLocation();
  const year = new Date().getFullYear();

  const handleLink = (e, to) => {
    const [path, anchor] = to.split("#");
    if (anchor && (path || "/") === pathname) {
      e.preventDefault();
      scrollTo(`#${anchor}`);
    }
  };

  return (
    <FooterShell curtain={curtain}>
      <div className="pt-[7.8vw] max-lg:pt-28 pb-[3.9vw] max-lg:pb-10 px-[3.9vw] max-lg:px-6 flex flex-col lg:flex-row lg:justify-between gap-10">
        <div className="lg:w-[36vw]">
          <Link
            to="/"
            aria-label="Bill AI home"
            className="inline-flex items-center gap-[1vw] max-lg:gap-3 text-[4.56vw] max-lg:text-[clamp(1.6rem,9.2vw,3rem)] font-medium leading-none tracking-[-0.04em] whitespace-nowrap"
          >
            <img src={LOGO_ICON} alt="" className="h-[0.9em] w-auto" />
            <span>
              Bill AI<span className="text-blue-500">.</span>
            </span>
          </Link>
          <p className="mt-[1.1vw] max-lg:mt-4 text-[length:max(0.98vw,12.3px)] max-lg:text-sm leading-[1.5] text-white/80">
            Professional GST billing and invoicing for Indian businesses. Invoices, challans, payments, expenses and reports in one simple desk.
          </p>
          <p className="mt-[0.8vw] max-lg:mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:max(1.1vw,13.9px)] max-lg:text-sm">
            <a href="https://www.technovanam.in" target="_blank" rel="noopener noreferrer" className="hover:text-blue-400 transition-colors">
              www.technovanam.in
            </a>
            <span className="w-1 h-1 rounded-full bg-white" aria-hidden="true" />
            <Link to="/contact" className="hover:text-blue-400 transition-colors">
              Talk to sales
            </Link>
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap gap-x-[6vw] gap-y-8 max-lg:gap-x-14 lg:mr-[3.9vw]">
          {FOOTER_COLUMNS.map((col, i) => (
            <ul key={i} className="flex flex-col gap-[0.65vw] max-lg:gap-2 min-w-[9vw]">
              {col.map((l) => (
                <li key={l.label}>
                  <Link to={l.to} onClick={(e) => handleLink(e, l.to)} className={footLink}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </nav>
      </div>

      <div className="grid lg:grid-cols-3 border-t border-white/10 text-[length:max(1.04vw,13.1px)] max-lg:text-sm">
        <p className="h-[5.86vw] max-lg:h-auto max-lg:py-5 flex items-center px-[3.9vw] max-lg:px-6 text-white/80">GST-ready billing, made in India</p>
        <p className="h-[5.86vw] max-lg:h-auto max-lg:py-5 flex items-center justify-center max-lg:justify-start px-6 lg:border-l border-white/10 text-white/80">
          © {year} Techno Vanam Innovations. All rights reserved.
        </p>
        <div className="h-[5.86vw] max-lg:h-auto max-lg:py-5 flex items-center justify-end max-lg:justify-start px-[3.9vw] max-lg:px-6 lg:border-l border-white/10">
          <button
            type="button"
            onClick={scrollToTop}
            aria-label="Back to top"
            className="w-[2.6vw] h-[2.6vw] min-w-10 min-h-10 rounded-full border border-white/20 flex items-center justify-center text-white hover:bg-blue-600 hover:border-blue-600 transition-colors cursor-pointer"
          >
            <ArrowUp className="w-[1.1vw] h-[1.1vw] min-w-4 min-h-4" />
          </button>
        </div>
      </div>
    </FooterShell>
  );
}

// `footerCta` adds the blue closing banner above the footer; `curtain`
// reveals the footer from underneath the page
export function MarketingLayout({ children, footerCta = true, curtain = false, navDark = false }) {
  useHashScroll();
  return (
    <div className="font-mazzard text-neutral-900 bg-white overflow-x-clip">
      <MarqueeKeyframes />
      <Navbar dark={navDark} />
      <main>{children}</main>
      {footerCta && <ClosingBanner />}
      <Footer curtain={curtain} />
    </div>
  );
}
