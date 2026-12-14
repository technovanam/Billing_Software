/**
 * Contact page: ways to reach us as cards that rise in, then the existing
 * multi-step contact form (moved here from the old pricing page).
 */
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Mail as MailIcon, LifeBuoy, Globe, ArrowUpRight } from "lucide-react";
import { MarketingLayout } from "../marketing";
import { ContactSalesSection, usePublicPlans } from "../sales";
import { COMPANY, SUPPORT_EMAIL, LEGAL_LINKS } from "./LegalLayout";

const EASE = [0.22, 1, 0.36, 1];

const WAYS = [
  { icon: MailIcon, title: "Email us", text: "For support, billing and account questions. We reply within one working day.", action: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` },
  { icon: LifeBuoy, title: "Talk to sales", text: "Larger teams, many outlets or a custom setup? Tell us about your business below.", action: "Fill in the form", href: "#contact-sales" },
  { icon: Globe, title: COMPANY, text: "Bill AI is built and run by Techno Vanam Innovations.", action: "www.technovanam.in", href: "https://www.technovanam.in", external: true },
];

export default function ContactPage() {
  const { plans } = usePublicPlans();
  const jump = (e, href) => {
    if (!href.startsWith("#")) return;
    e.preventDefault();
    const el = document.querySelector(href);
    if (window.__lenis) window.__lenis.scrollTo(el, { offset: -90 });
    else el?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <MarketingLayout footerCta={false}>
      <section className="relative pt-40 pb-20 bg-white overflow-hidden">
        <div className="absolute -right-40 -top-20 w-[620px] h-[620px] rounded-full bg-blue-200/50 blur-[140px] pointer-events-none" />
        <div className="relative w-full max-w-[1240px] mx-auto px-5 sm:px-8">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm font-semibold text-blue-600">
            Contact
          </motion.p>
          {["We're here", "to help."].map((line, i) => (
            <div key={line} className="overflow-hidden">
              <motion.h1 initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1, delay: i * 0.1, ease: EASE }} className={`text-[clamp(2.8rem,7vw,6.4rem)] font-semibold leading-[0.98] tracking-[-0.055em] ${i ? "text-blue-600" : "text-slate-900"}`}>
                {line}
              </motion.h1>
            </div>
          ))}
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-6 max-w-lg text-lg text-slate-600">
            Questions about Bill AI, your account or a payment? Reach out and a real person will get back to you.
          </motion.p>

          <div className="mt-14 grid md:grid-cols-3 gap-4">
            {WAYS.map((w, i) => (
              <motion.a
                key={w.title}
                href={w.href}
                onClick={(e) => jump(e, w.href)}
                {...(w.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.35 + i * 0.1, ease: EASE }}
                className="group relative flex flex-col rounded-[28px] border border-slate-200 bg-white p-7 overflow-hidden hover:border-transparent hover:shadow-[0_30px_60px_-35px_rgba(15,23,42,0.45)] transition-all duration-300"
              >
                <span className="absolute left-1/2 top-full w-[220%] aspect-square -translate-x-1/2 rounded-full bg-blue-600 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[60%]" />
                <span className="relative flex items-center justify-between">
                  <span className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center transition-colors duration-500 group-hover:bg-white/20 group-hover:text-white">
                    <w.icon className="w-6 h-6" />
                  </span>
                  <ArrowUpRight className="w-5 h-5 text-slate-400 transition-all duration-500 group-hover:text-white group-hover:rotate-45" />
                </span>
                <span className="relative mt-10 text-xl font-semibold text-slate-900 transition-colors duration-500 group-hover:text-white">{w.title}</span>
                <span className="relative mt-2 text-sm text-slate-600 transition-colors duration-500 group-hover:text-white/85">{w.text}</span>
                <span className="relative mt-5 text-sm font-semibold text-blue-600 break-all transition-colors duration-500 group-hover:text-white">{w.action}</span>
              </motion.a>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-500">
            {LEGAL_LINKS.filter((l) => l.to !== "/contact").map((l) => (
              <Link key={l.to} to={l.to} className="hover:text-blue-600 transition-colors">
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </section>
      <ContactSalesSection plans={plans} selectedPlan={{ name: "" }} />
    </MarketingLayout>
  );
}
