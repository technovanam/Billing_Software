/**
 * Shared frame for the legal pages (privacy, terms, refunds): a short hero
 * with the last-updated date, a sticky contents list that follows the
 * section you are reading, and the sections themselves. Each section is
 * { id, title, body } where body is JSX.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { MarketingLayout } from "../marketing";

export const COMPANY = "Techno Vanam Innovations";
export const PRODUCT = "Bill AI";
export const SUPPORT_EMAIL = "support@technovanam.com";
export const UPDATED = "14 December 2026";

const EASE = [0.22, 1, 0.36, 1];

export const LEGAL_LINKS = [
  { label: "Privacy Policy", to: "/privacy" },
  { label: "Terms & Conditions", to: "/terms" },
  { label: "Refund & Cancellation", to: "/refund-policy" },
  { label: "Contact Us", to: "/contact" },
];

export function Mail() {
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-blue-600 hover:underline">
      {SUPPORT_EMAIL}
    </a>
  );
}

export function List({ items }) {
  return (
    <ul className="mt-3 space-y-2">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-[0.6em] w-1.5 h-1.5 shrink-0 rounded-full bg-blue-600" />
          <span>{it}</span>
        </li>
      ))}
    </ul>
  );
}

function useActive(ids) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (seen[0]) setActive(seen[0].target.id);
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids]);
  return active;
}

export default function LegalLayout({ eyebrow = "Legal", title, intro, sections }) {
  const ids = sections.map((s) => s.id);
  const active = useActive(ids);
  const jump = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (window.__lenis) window.__lenis.scrollTo(el, { offset: -110 });
    else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 110, behavior: "smooth" });
  };

  return (
    <MarketingLayout>
      <section className="relative pt-40 pb-16 bg-slate-50 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none [background-image:radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent)] opacity-60" />
        <div className="relative w-full max-w-[1140px] mx-auto px-5 sm:px-8">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm font-semibold text-blue-600">
            {eyebrow}
          </motion.p>
          <div className="overflow-hidden">
            <motion.h1 initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1, ease: EASE }} className="mt-3 text-[clamp(2.4rem,5.5vw,4.6rem)] font-semibold leading-[1.02] tracking-[-0.05em] text-slate-900">
              {title}
            </motion.h1>
          </div>
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mt-5 max-w-2xl text-lg text-slate-600">
            {intro}
          </motion.p>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-6 inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-4 py-1.5 text-sm text-slate-500">
            Last updated <span className="font-semibold text-slate-800">{UPDATED}</span>
          </motion.p>
        </div>
      </section>

      <section className="py-16 bg-white">
        <div className="w-full max-w-[1140px] mx-auto px-5 sm:px-8 grid lg:grid-cols-[240px_1fr] gap-12">
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-28">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">On this page</p>
              <ul className="mt-4 space-y-1 border-l border-slate-200">
                {sections.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => jump(s.id)} className={`relative -ml-px block w-full text-left pl-4 py-1.5 text-sm cursor-pointer transition-colors ${active === s.id ? "text-blue-600 font-semibold" : "text-slate-500 hover:text-slate-900"}`}>
                      {active === s.id && <motion.span layoutId="legal-active" className="absolute left-0 top-0 bottom-0 w-0.5 bg-blue-600" />}
                      {s.title}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-8 space-y-2 text-sm">
                {LEGAL_LINKS.map((l) => (
                  <Link key={l.to} to={l.to} className="block text-slate-500 hover:text-blue-600 transition-colors">
                    {l.label} →
                  </Link>
                ))}
              </div>
            </nav>
          </aside>

          <article className="min-w-0 max-w-[760px] text-[16.5px] leading-[1.75] text-slate-700">
            {sections.map((s, i) => (
              <motion.section key={s.id} id={s.id} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.6, ease: EASE }} className="scroll-mt-28 pb-10 mb-10 border-b border-slate-100 last:border-0">
                <h2 className="flex items-baseline gap-3 text-2xl font-semibold tracking-tight text-slate-900">
                  <span className="text-sm font-semibold tabular-nums text-blue-600">{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </h2>
                <div className="mt-4 space-y-4">{s.body}</div>
              </motion.section>
            ))}
            <div className="rounded-3xl bg-slate-50 border border-slate-200 p-7">
              <p className="font-semibold text-slate-900">Questions about this page?</p>
              <p className="mt-1">
                Write to us at <Mail /> or use our{" "}
                <Link to="/contact" className="font-semibold text-blue-600 hover:underline">
                  contact page
                </Link>
                .
              </p>
            </div>
          </article>
        </div>
      </section>
    </MarketingLayout>
  );
}
