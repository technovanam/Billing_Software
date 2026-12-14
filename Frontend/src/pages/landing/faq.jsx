// FAQ: sticky heading with a search box on the left; category tabs with a
// sliding pill and numbered question cards that open smoothly on the right.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export const LANDING_FAQS = [
  {
    category: "General",
    items: [
      {
        q: "Who is Bill AI for?",
        a: "Small and medium businesses in India — shops, wholesalers, service providers, agencies and freelancers — that need GST invoices, payment tracking and clear reports.",
      },
      {
        q: "What does the AI Assistant do?",
        a: "It answers questions about your live billing data — today's sales, who owes money, top products, GST totals — and can validate a GSTIN.",
      },
      {
        q: "Is my data kept separate from other businesses?",
        a: "Yes. Every business's data is stored separately and protected by Firebase authentication. Inactive sessions are signed out automatically.",
      },
    ],
  },
  {
    category: "Invoicing",
    items: [
      {
        q: "Is the invoice format GST compliant?",
        a: "Yes. Invoices calculate CGST, SGST or IGST from HSN codes and tax rates, support TDS deduction and optional round-off, and print the amount in words.",
      },
      {
        q: "Can invoices be generated automatically?",
        a: "Recurring invoices are created automatically on their schedule and emailed to your clients. You can pause, resume or edit them at any time.",
      },
      {
        q: "Can I create delivery challans too?",
        a: "Yes. Delivery challans have their own module with reference numbers, items, an amount summary, declaration and a print-ready preview.",
      },
    ],
  },
  {
    category: "Payments",
    items: [
      {
        q: "Can I record partial payments?",
        a: "Yes. Record full or partial payments with method, transaction ID and date. The invoice shows the paid amount and balance due, and keeps a full transaction history.",
      },
      {
        q: "How do my clients pay online?",
        a: "Each invoice can have a secure payment link. Clients open it and pay through Razorpay, and the payment is recorded against the invoice.",
      },
    ],
  },
  {
    category: "Plans",
    items: [
      {
        q: "Is there a free plan?",
        a: "Yes, you can start on the free Starter plan and upgrade whenever your business needs more users, branches or invoices.",
      },
      {
        q: "Can I get a plan tailored to my business?",
        a: "Yes. Fill in the contact sales form with your team size and needs, and our team will get back to you with the right plan.",
      },
    ],
  },
];

const EASE = [0.22, 1, 0.36, 1];

function FaqRow({ item, open, onToggle }) {
  return (
    <li className="border-b border-slate-200">
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between gap-6 py-6 text-left cursor-pointer group">
        <span className={`text-lg font-medium transition-colors ${open ? "text-blue-600" : "text-slate-900 group-hover:text-blue-600"}`}>{item.q}</span>
        <span className={`shrink-0 w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${open ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 text-slate-500"}`}>
          <motion.span animate={{ rotate: open ? 45 : 0 }} transition={{ duration: 0.25 }}>
            <Plus className="w-4 h-4" />
          </motion.span>
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
            <p className="pb-6 pr-14 text-base leading-relaxed text-slate-600">{item.a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

export function FaqSection({ id = "faq", groups = LANDING_FAQS, title = "Questions?", desc = "We've got answers", className = "bg-white" }) {
  const items = groups.flatMap((g) => g.items);
  const [open, setOpen] = useState(0);

  return (
    <section id={id} className={`py-28 ${className}`}>
      <div className="w-full max-w-3xl mx-auto px-5 sm:px-8">
        <div className="text-center">
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-blue-600">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" /> FAQ
          </p>
          <h2 className="mt-3 text-[clamp(2.1rem,4vw,3.4rem)] font-semibold tracking-[-0.035em] leading-[1.05] text-slate-900">
            {title} <span className="text-slate-400">{desc}</span>
          </h2>
        </div>

        <ul className="mt-12 border-t border-slate-200">
          {items.map((item, i) => (
            <FaqRow key={item.q} item={item} open={open === i} onToggle={() => setOpen(open === i ? -1 : i)} />
          ))}
        </ul>

        <p className="mt-10 text-center text-slate-600">
          Still have a question?{" "}
          <Link to="/contact" className="font-semibold text-blue-600 hover:text-blue-700">
            Talk to our team
          </Link>
        </p>
      </div>
    </section>
  );
}
