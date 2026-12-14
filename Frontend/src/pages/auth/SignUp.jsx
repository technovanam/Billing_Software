/**
 * Request access. Accounts are not created from the website: a company tells
 * us about itself here, the request lands in Super Admin → Support Tickets,
 * and we create their login (Backend: npm run create-account) with sample data.
 * Meanwhile the public demo is one click away.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import AuthShell from "../../components/auth/AuthShell";
import { backendUrl } from "../../lib/backend";

const BUSINESS_TYPES = ["Retail shop", "Wholesale / distribution", "Manufacturing", "Services / agency", "Freelancer", "Other"];
const TEAM = ["Just me", "2–5", "6–20", "20+"];
const EMPTY = { name: "", company: "", email: "", phone: "", city: "", type: "", team: "", message: "", website: "" };

function Field({ id, label, optional, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1">
        {label} {optional && <span className="font-medium normal-case tracking-normal text-slate-400">(optional)</span>}
      </label>
      <input id={id} {...props} className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm placeholder:text-gray-400 focus:border-blue-500 transition-colors" />
    </div>
  );
}

function Chips({ label, options, value, onChange }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">{label}</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const on = value === o;
          return (
            <button key={o} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? "" : o)} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium cursor-pointer transition-colors ${on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 text-slate-700 hover:border-slate-900"}`}>
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function SignUp() {
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) return setError("Please enter your name.");
    if (!form.company.trim()) return setError("Please enter your business name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError("Please enter a valid email address.");
    setStatus("sending");
    const message = [
      "Account request from the website.",
      form.type && `Business type: ${form.type}`,
      form.city && `City: ${form.city}`,
      form.message && `\n${form.message}`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      const res = await fetch(backendUrl("/api/public/contact-sales"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name, email: form.email, phone: form.phone, company: form.company, teamSize: form.team, plan: "Account request", message, website: form.website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send your request. Please try again.");
      setStatus("sent");
    } catch (err) {
      setError(err.message === "Failed to fetch" ? "Could not reach the server. Please try again." : err.message);
      setStatus("idle");
    }
  };

  const nav = (
    <span className="flex items-center gap-2 text-slate-500">
      <span className="hidden sm:inline">Already have an account?</span>
      <Link to="/signin" className="font-semibold text-slate-900 border border-slate-300 px-3.5 py-1.5 rounded-xl hover:bg-slate-50 transition-colors">
        Sign in
      </Link>
    </span>
  );

  return (
    <AuthShell mode="signup" nav={nav}>
      <div className="w-full max-w-lg">
        <AnimatePresence mode="wait">
          {status === "sent" ? (
            <motion.div key="sent" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center">
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 15 }} className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
                <svg viewBox="0 0 24 24" className="h-8 w-8 text-emerald-600" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.25, duration: 0.5 }} />
                </svg>
              </motion.span>
              <h1 className="mt-6 text-2xl font-bold text-gray-900">Request received</h1>
              <p className="mt-2 text-sm text-gray-500">
                Thanks, {form.name.split(" ")[0]}. We&apos;ll set up {form.company} on Bill AI and email your login to <span className="font-semibold text-gray-700">{form.email}</span>, usually within one working day.
              </p>
              <Link to="/signin" className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors">
                Explore the live demo meanwhile →
              </Link>
            </motion.div>
          ) : (
            <motion.form key="form" onSubmit={submit} noValidate exit={{ opacity: 0, y: -16 }} className="space-y-4">
              <div className="mb-2">
                <h1 className="text-2xl font-bold text-gray-900">
                  Request <span className="text-blue-600">Bill AI</span> for your business
                </h1>
                <p className="mt-1 text-sm text-gray-500">We set up every account ourselves, with sample data so you can start right away.</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <Field id="name" label="Your name" value={form.name} onChange={set("name")} autoComplete="name" placeholder="Priya Raman" />
                <Field id="company" label="Business name" value={form.company} onChange={set("company")} autoComplete="organization" placeholder="Raman Traders" />
                <Field id="email" label="Work email" type="email" value={form.email} onChange={set("email")} autoComplete="email" placeholder="you@company.com" />
                <Field id="phone" label="Phone" optional value={form.phone} onChange={set("phone")} autoComplete="tel" inputMode="tel" placeholder="98xxxxxxxx" />
              </div>
              <Field id="city" label="City" optional value={form.city} onChange={set("city")} autoComplete="address-level2" placeholder="Coimbatore" />
              <Chips label="What do you do?" options={BUSINESS_TYPES} value={form.type} onChange={set("type")} />
              <Chips label="Team size" options={TEAM} value={form.team} onChange={set("team")} />
              <div>
                <label htmlFor="message" className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1">
                  Anything we should know? <span className="font-medium normal-case tracking-normal text-slate-400">(optional)</span>
                </label>
                <textarea id="message" rows={3} value={form.message} onChange={set("message")} placeholder="How you bill today, how many invoices a month…" className="w-full resize-none rounded-xl border border-gray-300 px-4 py-3 text-sm placeholder:text-gray-400 focus:border-blue-500 transition-colors" />
              </div>
              {/* Honeypot: hidden from people, filled only by bots */}
              <input type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} className="hidden" aria-hidden="true" />

              {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

              <button type="submit" disabled={status === "sending"} className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-60 cursor-pointer">
                {status === "sending" ? "Sending…" : "Request my account →"}
              </button>
              <p className="text-center text-sm text-gray-500">
                Just looking?{" "}
                <Link to="/signin" className="font-semibold text-blue-600 hover:text-blue-700">
                  Try the live demo
                </Link>
              </p>
              <p className="text-center text-xs text-gray-500">
                By sending this you agree to our{" "}
                <Link to="/terms" className="font-semibold text-gray-700 underline underline-offset-2 hover:text-blue-600">
                  Terms
                </Link>{" "}
                and{" "}
                <Link to="/privacy" className="font-semibold text-gray-700 underline underline-offset-2 hover:text-blue-600">
                  Privacy Policy
                </Link>
                .
              </p>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </AuthShell>
  );
}
