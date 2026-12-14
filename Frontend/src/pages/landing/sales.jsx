// Pricing plans, plan comparison and the contact-sales form, shared by the
// landing page and the contact page.
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { collection, getDocs } from "firebase/firestore";
import {
  Check,
  X,
  Loader2,
  Headphones,
  ArrowRight,
  Send,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { db } from "../../lib/firebase/config";
import { AVAILABLE_FEATURES, planHasFeature } from "../../utils/planFeatures";
import { IconChip, scrollTo } from "./marketing";

import { BACKEND_URL } from "../../lib/backend";

const BACKEND = BACKEND_URL;

// Shown until the super admin publishes plans in Subscription Plans.
// PLACEHOLDER PRICES — replace with real pricing or create plans in the super admin portal.
const DEFAULT_PLANS = [
  {
    id: "default_starter",
    name: "Starter",
    description: "For freelancers and small shops getting started with GST billing.",
    monthlyPrice: 0,
    annualPrice: 0,
    limits: { users: 1, branches: 1, products: 100, invoices: 50 },
    features: { billing: true },
  },
  {
    id: "default_business",
    name: "Business",
    description: "For growing businesses that bill every day and need reports.",
    monthlyPrice: 499,
    annualPrice: 4990,
    popular: true,
    limits: { users: 5, branches: 2, products: 2000, invoices: 1000 },
    features: { billing: true, reports: true, whatsapp: true, inventory: true },
  },
  {
    id: "default_enterprise",
    name: "Enterprise",
    description: "Multiple outlets, larger teams and custom integrations.",
    isCustom: true,
    limits: { users: 50, branches: 20, products: 100000, invoices: 100000 },
    features: { billing: true, multiBranch: true, reports: true, whatsapp: true, api: true, crm: true, inventory: true },
  },
];

// Plans come from the super admin's Subscription Plans (publicly readable).
// Fetched once per session and shared, so moving between pages is instant.
let plansCache = null;
let plansRequest = null;

export function loadPublicPlans() {
  if (!plansRequest) {
    plansRequest = getDocs(collection(db, "subscriptionPlans"))
      .then((snap) => {
        const plans = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((p) => !p.status || String(p.status).toLowerCase() === "active")
          .sort((a, b) => (a.monthlyPrice || a.price || 0) - (b.monthlyPrice || b.price || 0));
        return plans.length ? plans : DEFAULT_PLANS;
      })
      .catch(() => DEFAULT_PLANS)
      .then((plans) => {
        plansCache = plans;
        return plans;
      });
  }
  return plansRequest;
}

export function usePublicPlans() {
  const [plans, setPlans] = useState(plansCache);

  useEffect(() => {
    if (plansCache) return undefined;
    let cancelled = false;
    loadPublicPlans().then((p) => !cancelled && setPlans(p));
    return () => {
      cancelled = true;
    };
  }, []);

  return { plans: plans || [], loading: !plans };
}

export const formatINR = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
export const monthlyOf = (plan) => plan.monthlyPrice || plan.price || 0;
export const yearlyOf = (plan) => plan.annualPrice || (plan.price || 0) * 10;

export function planLimits(plan) {
  return [
    ["User seats", plan.limits?.users || 1],
    ["Branches", plan.limits?.branches || 1],
    ["Products", (plan.limits?.products || 50).toLocaleString("en-IN")],
    ["Invoices / month", (plan.limits?.invoices || 100).toLocaleString("en-IN")],
  ];
}

// Best yearly saving across paid plans, as a whole percentage
export function maxYearlySaving(plans) {
  return plans.reduce((best, p) => {
    const m = monthlyOf(p);
    if (p.isCustom || !m) return best;
    return Math.max(best, Math.round((1 - yearlyOf(p) / (m * 12)) * 100));
  }, 0);
}

// Price that rolls each changed character up into place (monthly <-> yearly)
export function RollingPrice({ text, className = "text-gray-900" }) {
  return (
    <span className={`inline-flex overflow-hidden text-5xl font-semibold tracking-[-0.04em] tabular-nums ${className}`} aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={i} className="relative inline-block" aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={ch}
              className="inline-block"
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "-100%", opacity: 0 }}
              transition={{ duration: 0.35, delay: i * 0.03, ease: [0.22, 1, 0.36, 1] }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

function PlanCard({ plan, annual, onContactSales, index = 0 }) {
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const monthly = monthlyOf(plan);
  const yearly = yearlyOf(plan);
  const included = AVAILABLE_FEATURES.filter((f) => planHasFeature(plan, f));
  const excluded = AVAILABLE_FEATURES.filter((f) => !planHasFeature(plan, f));
  const popular = !!plan.popular;

  let price;
  let note;
  if (plan.isCustom) {
    price = "Custom";
    note = "Tailored to your business";
  } else if (monthly === 0) {
    price = "Free";
    note = "Free forever, no card needed";
  } else if (annual) {
    price = formatINR(Math.round(yearly / 12));
    note = `${formatINR(yearly)} billed yearly`;
  } else {
    price = formatINR(monthly);
    note = `or ${formatINR(yearly)} billed yearly`;
  }

  const ctaLabel = plan.isCustom ? "Contact sales" : monthly === 0 ? "Start for free" : `Choose ${plan.name}`;
  const onCta = () => (plan.isCustom ? onContactSales(plan.name) : navigate("/signup"));

  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -6 }}
      className={`relative rounded-[28px] flex flex-col p-7 transition-shadow ${
        popular
          ? "bg-slate-900 text-white shadow-[0_40px_80px_-30px_rgba(37,99,235,0.65)] ring-1 ring-blue-500/40"
          : "bg-white text-slate-900 border border-slate-200 hover:shadow-xl"
      }`}
    >
      {popular && (
        <>
          <span className="pointer-events-none absolute -top-px left-10 right-10 h-px bg-gradient-to-r from-transparent via-blue-400 to-transparent" />
          <span className="absolute top-6 right-6 inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-semibold">
            <Sparkles className="w-3 h-3" /> Most popular
          </span>
        </>
      )}

      <h3 className="text-lg font-semibold">{plan.name}</h3>
      <p className={`mt-1 text-sm leading-snug min-h-[40px] pr-24 ${popular ? "text-slate-400" : "text-slate-500"}`}>{plan.description}</p>

      <div className="mt-7 flex items-baseline gap-1.5">
        <RollingPrice text={price} className={popular ? "text-white" : "text-slate-900"} />
        {!plan.isCustom && monthly > 0 && <span className={`text-sm ${popular ? "text-slate-400" : "text-slate-400"}`}>/month</span>}
      </div>
      <p className={`text-xs mt-1.5 h-4 ${popular ? "text-blue-300" : "text-slate-500"}`}>{note}</p>

      <button
        type="button"
        onClick={onCta}
        className={`group mt-7 w-full inline-flex items-center justify-center gap-2 py-3.5 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
          popular
            ? "bg-blue-600 text-white hover:bg-blue-500"
            : plan.isCustom
              ? "border border-slate-300 text-slate-800 hover:border-slate-900"
              : "bg-slate-900 text-white hover:bg-slate-800"
        }`}
      >
        {ctaLabel}
        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
      </button>

      <dl className={`mt-7 space-y-2.5 text-sm`}>
        {planLimits(plan).map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-2">
            <dt className={popular ? "text-slate-400" : "text-slate-500"}>{label}</dt>
            <span className={`flex-1 border-b border-dotted ${popular ? "border-slate-700" : "border-slate-300"}`} />
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className={`mt-7 pt-6 border-t flex-1 ${popular ? "border-white/10" : "border-slate-100"}`}>
        <ul className="space-y-2.5 text-sm">
          {included.map((feat) => (
            <li key={feat.id} className="flex items-center gap-2.5">
              <span className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 ${popular ? "bg-blue-500/20 text-blue-300" : "bg-blue-50 text-blue-600"}`}>
                <Check className="w-3 h-3" strokeWidth={3} />
              </span>
              <span className={popular ? "text-slate-200" : "text-slate-700"}>{feat.name}</span>
            </li>
          ))}
          {showAll &&
            excluded.map((feat) => (
              <li key={feat.id} className={`flex items-center gap-2.5 ${popular ? "text-slate-600" : "text-slate-400"}`}>
                <span className="w-5 h-5 flex items-center justify-center flex-shrink-0">
                  <X className="w-3 h-3" />
                </span>
                <span className="line-through">{feat.name}</span>
              </li>
            ))}
        </ul>
        {excluded.length > 0 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className={`mt-4 text-xs font-medium cursor-pointer ${popular ? "text-blue-300 hover:text-blue-200" : "text-blue-600 hover:text-blue-700"}`}
          >
            {showAll ? "Hide what's not included" : `Show ${excluded.length} not included`}
          </button>
        )}
      </div>
    </motion.div>
  );
}

export function BillingToggle({ annual, onChange, saving = 0 }) {
  return (
    <div className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-full p-1.5">
      {[
        [false, "Monthly"],
        [true, "Yearly"],
      ].map(([value, label]) => (
        <button
          key={label}
          onClick={() => onChange(value)}
          className={`relative flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-colors cursor-pointer ${
            annual === value ? "text-white" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          {annual === value && (
            <motion.span layoutId="billing-toggle-pill" className="absolute inset-0 rounded-full bg-blue-600" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
          )}
          <span className="relative">{label}</span>
          {value && saving > 0 && (
            <span className={`relative text-[10px] font-bold px-1.5 py-0.5 rounded-full ${annual ? "bg-green-400 text-gray-900" : "bg-green-100 text-green-700"}`}>
              Save {saving}%
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// Plan cards with a monthly / yearly switch. Pass `annual` + `onAnnualChange`
// to control the switch from outside (it is then not rendered here).
export function PricingPlans({ plans, loading, onContactSales, annual: annualProp, onAnnualChange }) {
  const [annualState, setAnnualState] = useState(false);
  const controlled = typeof annualProp === "boolean";
  const annual = controlled ? annualProp : annualState;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-gray-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600" /> Loading plans…
      </div>
    );
  }

  if (!plans.length) {
    return (
      <div className="max-w-2xl mx-auto bg-white rounded-xl border border-gray-200 shadow-sm p-8 text-center">
        <div className="flex justify-center">
          <IconChip icon={Headphones} tone="blue" />
        </div>
        <h3 className="text-lg font-bold text-gray-900 mt-4 mb-2">Plans tailored to your business</h3>
        <p className="text-sm text-gray-600 mb-6">Tell us about your team and billing volume, and we&apos;ll recommend the right plan.</p>
        <button
          onClick={() => onContactSales("")}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors"
        >
          Contact Sales <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <>
      {!controlled && (
        <div className="flex justify-center mb-12">
          <BillingToggle annual={annual} onChange={onAnnualChange || setAnnualState} saving={maxYearlySaving(plans)} />
        </div>
      )}
      <div
        className={`grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch ${
          plans.length >= 4 ? "xl:grid-cols-4" : plans.length === 3 ? "lg:grid-cols-3 max-w-6xl mx-auto" : "max-w-3xl mx-auto"
        }`}
      >
        {plans.map((plan, i) => (
          <PlanCard key={plan.id} plan={plan} annual={annual} onContactSales={onContactSales} index={i} />
        ))}
      </div>
      <p className="text-center text-sm text-gray-500 mt-10">
        Need something bigger?{" "}
        <button onClick={() => onContactSales("")} className="font-medium text-blue-600 hover:text-blue-700">
          Talk to our sales team
        </button>
      </p>
    </>
  );
}


// Side-by-side table of every plan's limits and features
export function PlanComparison({ plans }) {
  if (!plans.length) return null;
  const limitRows = planLimits(plans[0]).map(([label], i) => ({
    label,
    values: plans.map((p) => planLimits(p)[i][1]),
  }));
  const colClass = (p) => (p.popular ? "bg-blue-50/60" : "");

  const groupRow = (label) => (
    <tr>
      <td className="px-5 pt-6 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">{label}</td>
      {plans.map((p) => (
        <td key={p.id} className={colClass(p)} />
      ))}
    </tr>
  );

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
      <table className="w-full text-sm min-w-[640px]">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="text-left font-semibold text-gray-500 px-5 py-5 w-1/3 align-bottom">Plans</th>
            {plans.map((p) => (
              <th key={p.id} className={`text-center px-5 py-5 align-bottom ${colClass(p)}`}>
                {p.popular && <span className="block text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-1">Most popular</span>}
                <span className="block text-base font-bold text-gray-900">{p.name}</span>
                <span className="block text-xs font-medium text-gray-500 mt-0.5">
                  {p.isCustom ? "Custom" : monthlyOf(p) === 0 ? "Free" : `${formatINR(monthlyOf(p))}/mo`}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupRow("Usage limits")}
          {limitRows.map((row) => (
            <tr key={row.label} className="border-t border-gray-100">
              <td className="px-5 py-3.5 text-gray-700">{row.label}</td>
              {row.values.map((v, i) => (
                <td key={plans[i].id} className={`px-5 py-3.5 text-center font-semibold text-gray-900 ${colClass(plans[i])}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
          {groupRow("Features")}
          {AVAILABLE_FEATURES.map((feat) => (
            <tr key={feat.id} className="border-t border-gray-100">
              <td className="px-5 py-3.5 text-gray-700">{feat.name}</td>
              {plans.map((p) => (
                <td key={p.id} className={`px-5 py-3.5 ${colClass(p)}`}>
                  <div className="flex justify-center">
                    {planHasFeature(p, feat) ? (
                      <span className="w-6 h-6 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─── Contact sales ──────────────────────────────────────────────────────── */

const EMPTY_FORM = { name: "", email: "", phone: "", company: "", teamSize: "", plan: "", message: "", website: "" };
const TEAM_SIZES = ["Just me", "2–5 people", "6–20 people", "21–50 people", "50+ people"];


// Opens the contact form with a plan pre-selected
export function useContactSales() {
  // Wrapped in an object so picking the same plan twice still re-fills the form
  const [selectedPlan, setSelectedPlan] = useState({ name: "" });
  const contactSales = (planName) => {
    setSelectedPlan({ name: planName });
    scrollTo("#contact-sales");
  };
  return { selectedPlan, contactSales };
}

// Single-choice chips used instead of dropdowns
function ChipPicker({ label, options, value, onChange, id }) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-700 mb-2.5">{label}</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map(([val, text]) => {
          const on = value === val;
          return (
            <button
              key={text}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(on ? "" : val)}
              className={`relative h-10 px-4 rounded-xl text-sm font-medium border cursor-pointer transition-colors ${
                on ? "border-blue-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
              }`}
            >
              {on && <motion.span layoutId={`${id}-chip`} className="absolute inset-0 rounded-xl bg-blue-600" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className="relative">{text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const boxInput =
  "w-full rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 outline-none transition focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

function TextField({ label, required, hint, textarea, ...props }) {
  const Tag = textarea ? "textarea" : "input";
  return (
    <label className="block">
      <span className="flex items-baseline justify-between mb-2">
        <span className="text-sm font-medium text-slate-700">
          {label}
          {required && <span className="text-red-500"> *</span>}
        </span>
        {hint && <span className="text-xs text-slate-400">{hint}</span>}
      </span>
      <Tag {...props} required={required} className={`${boxInput} ${textarea ? "resize-none" : ""}`} />
    </label>
  );
}

const CONTACT_STEPS = [
  { key: "who", title: "First, who are we talking to?" },
  { key: "reach", title: "How do we reach you?" },
  { key: "team", title: "Tell us about your team." },
  { key: "help", title: "What can we help with?" },
];

// One line on the card: shows the placeholder faded until there's a value
function CardLine({ value, placeholder, className = "" }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={value ? "v" : "p"}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2 }}
        className={`block truncate ${value ? "" : "opacity-35"} ${className}`}
      >
        {value || placeholder}
      </motion.span>
    </AnimatePresence>
  );
}

// Live business card that fills in as the visitor types
function VisitingCard({ form, sent }) {
  return (
    <div className="[perspective:1400px]">
      <motion.div
        animate={{ rotateY: sent ? 180 : 0 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformStyle: "preserve-3d" }}
        className="relative aspect-[1.65/1] w-full max-w-[460px]"
      >
        {/* front */}
        <div className="absolute inset-0 rounded-[26px] p-7 text-white overflow-hidden [backface-visibility:hidden] bg-[linear-gradient(135deg,#1d4ed8_0%,#0b1220_70%)] shadow-[0_40px_80px_-30px_rgba(29,78,216,0.7)]">
          <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full border border-white/10" />
          <div className="absolute -right-6 -top-6 w-36 h-36 rounded-full border border-white/10" />
          <div className="relative h-full flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-[0.2em] text-blue-200 uppercase">Enquiry</span>
              <span className="w-10 h-7 rounded-md bg-gradient-to-br from-amber-200 to-amber-400" />
            </div>
            <div className="mt-auto">
              <CardLine value={form.name} placeholder="Your name" className="text-2xl font-semibold tracking-tight" />
              <CardLine value={form.company} placeholder="Company" className="mt-0.5 text-sm text-blue-200" />
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-300">
                <CardLine value={form.email} placeholder="you@company.com" />
                <CardLine value={form.phone} placeholder="+91 ·····" />
              </div>
              <div className="mt-4 flex gap-2 h-6">
                {[form.teamSize, form.plan].filter(Boolean).map((t) => (
                  <motion.span key={t} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium">
                    {t}
                  </motion.span>
                ))}
              </div>
            </div>
          </div>
        </div>
        {/* back */}
        <div className="absolute inset-0 rounded-[26px] bg-white border border-slate-200 flex flex-col items-center justify-center text-center p-7 [backface-visibility:hidden] [transform:rotateY(180deg)] shadow-[0_40px_80px_-30px_rgba(15,23,42,0.4)]">
          <svg viewBox="0 0 80 80" className="w-16 h-16" aria-hidden="true">
            <circle cx="40" cy="40" r="36" fill="#ecfdf5" />
            <path d="M25 41 L36 52 L56 30" fill="none" stroke="#10b981" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="mt-4 text-xl font-semibold text-slate-900">Card delivered</p>
          <p className="mt-1 text-sm text-slate-500">Our team will reach out shortly.</p>
        </div>
      </motion.div>
    </div>
  );
}

export function ContactSalesSection({ plans, selectedPlan }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState("");
  const last = CONTACT_STEPS.length - 1;

  // A plan picked from the pricing cards pre-fills the form
  useEffect(() => {
    if (selectedPlan.name) setForm((f) => ({ ...f, plan: selectedPlan.name }));
  }, [selectedPlan]);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setValue = (key) => (v) => setForm((f) => ({ ...f, [key]: v }));
  const formRef = useRef(null);
  const moved = useRef(false);
  const go = (n) => {
    moved.current = true;
    setDir(n > step ? 1 : -1);
    setStep(n);
  };
  useEffect(() => {
    if (!moved.current) return undefined;
    const t = setTimeout(() => formRef.current?.querySelector("input:not([name=website]), textarea")?.focus({ preventScroll: true }), 320);
    return () => clearTimeout(t);
  }, [step]);

  const send = async () => {
    setStatus("sending");
    setError("");
    try {
      const res = await fetch(`${BACKEND}/api/public/contact-sales`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send your message. Please try again.");
      setStatus("sent");
    } catch (err) {
      setError(err.message === "Failed to fetch" ? "Could not reach the server. Please try again shortly." : err.message);
      setStatus("error");
    }
  };

  // Only the current step's fields are rendered, so the browser checks just those
  const handleSubmit = (e) => {
    e.preventDefault();
    if (step < last) go(step + 1);
    else send();
  };

  const reset = () => {
    setForm(EMPTY_FORM);
    setStatus("idle");
    setStep(0);
  };

  const fields = {
    who: (
      <div className="space-y-5">
        <TextField label="Full name" required value={form.name} onChange={update("name")} maxLength={100} placeholder="e.g. Priya Raman" />
        <TextField label="Company" hint="Optional" value={form.company} onChange={update("company")} maxLength={150} placeholder="Business name" />
      </div>
    ),
    reach: (
      <div className="space-y-5">
        <TextField label="Work email" required type="email" value={form.email} onChange={update("email")} maxLength={200} placeholder="you@company.com" />
        <TextField label="Phone" hint="Optional" type="tel" value={form.phone} onChange={update("phone")} maxLength={30} placeholder="+91 98765 43210" />
      </div>
    ),
    team: (
      <div className="space-y-6">
        <ChipPicker id="team" label="Team size" options={TEAM_SIZES.map((t) => [t, t])} value={form.teamSize} onChange={setValue("teamSize")} />
        {plans.length > 0 && (
          <ChipPicker id="plan" label="Interested plan" options={[["", "Not sure yet"], ...plans.map((p) => [p.name, p.name])]} value={form.plan} onChange={setValue("plan")} />
        )}
      </div>
    ),
    help: (
      <TextField
        label="Your message"
        required
        textarea
        rows={5}
        value={form.message}
        onChange={update("message")}
        maxLength={2000}
        placeholder="A few lines about your business and what you need"
      />
    ),
  };

  const sent = status === "sent";

  return (
    <section id="contact-sales" className="py-28 bg-slate-50 overflow-hidden">
      <div className="w-full max-w-[1200px] mx-auto px-5 sm:px-8 grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        <div>
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-blue-600">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" /> Contact sales
          </p>
          <h2 className="mt-3 text-[clamp(2.1rem,4vw,3.6rem)] font-semibold tracking-[-0.035em] leading-[1.05] text-slate-900">
            Leave your card.
            <br />
            <span className="text-slate-400">We&apos;ll call you back.</span>
          </h2>
          <p className="mt-5 max-w-md text-slate-600 leading-relaxed">Four quick questions. A real person replies within one working day with a demo and pricing that fits.</p>
          <div className="mt-10">
            <VisitingCard form={form} sent={sent} />
          </div>
        </div>

        <div className="relative rounded-[32px] bg-white border border-slate-200 shadow-[0_40px_90px_-50px_rgba(15,23,42,0.45)] p-7 sm:p-9 min-h-[500px] flex flex-col">
          {sent ? (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex-1 flex flex-col justify-center">
              <h3 className="text-3xl font-semibold tracking-tight text-slate-900">Thanks{form.name ? `, ${form.name.split(" ")[0]}` : ""}!</h3>
              <p className="mt-3 text-slate-600">Your message is with our sales team. We&apos;ll get back to you at {form.email || "your email"}.</p>
              <button type="button" onClick={reset} className="mt-8 self-start text-sm font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                Send another message
              </button>
            </motion.div>
          ) : (
            <form ref={formRef} onSubmit={handleSubmit} className="flex-1 flex flex-col">
              {/* progress */}
              <div className="flex items-center gap-2">
                {CONTACT_STEPS.map((s, i) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => i < step && go(i)}
                    aria-label={`Step ${i + 1}`}
                    className={`h-1.5 flex-1 rounded-full overflow-hidden bg-slate-100 ${i < step ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <motion.span className="block h-full bg-blue-600 origin-left" animate={{ scaleX: i <= step ? 1 : 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} />
                  </button>
                ))}
              </div>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                Step {step + 1} of {CONTACT_STEPS.length}
              </p>

              <div className="relative flex-1 mt-2">
                <AnimatePresence mode="wait" initial={false} custom={dir}>
                  <motion.div
                    key={step}
                    custom={dir}
                    initial={{ opacity: 0, x: dir * 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: dir * -40 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <h3 className="mt-1 text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-900">{CONTACT_STEPS[step].title}</h3>
                    <div className="mt-7">{fields[CONTACT_STEPS[step].key]}</div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Honeypot for bots — hidden from people and screen readers */}
              <input type="text" name="website" value={form.website} onChange={update("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

              {status === "error" && (
                <div className="mt-6 flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2.5">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  {error}
                </div>
              )}

              <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => go(step - 1)}
                  className={`h-12 px-5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:border-slate-400 hover:text-slate-900 cursor-pointer ${step === 0 ? "invisible" : ""}`}
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={status === "sending"}
                  className="group inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {status === "sending" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Sending…
                    </>
                  ) : step < last ? (
                    <>
                      Next <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  ) : (
                    <>
                      Send <Send className="w-4 h-4 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />
                    </>
                  )}
                </button>
              </div>
              <p className="mt-4 text-xs text-slate-400">We only use your details to reply to this enquiry.</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
