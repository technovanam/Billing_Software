/**
 * Solutions content shared by the three Solutions page designs.
 */
import { Store, Warehouse, Briefcase, UserRound, Factory, RefreshCcw, Wallet, BadgePercent, Zap, BarChart3 } from "lucide-react";

export const EASE = [0.22, 1, 0.36, 1];

export const ACCENT = { blue: "#2563eb", indigo: "#6366f1", purple: "#8b5cf6", emerald: "#10b981", orange: "#f97316", rose: "#f43f5e", amber: "#f59e0b" };

export const INDUSTRIES = [
  {
    id: "retail",
    icon: Store,
    tone: "blue",
    title: "Retail & Shops",
    tagline: "Fast counter billing with a catalogue that keeps up.",
    before: ["Handwritten or spreadsheet bills", "Working out GST by hand", "No idea what's running out of stock"],
    points: [
      "Product autocomplete with HSN codes and tax rates",
      "Item-wise GST rates on every product",
      "Daily sales answered by the AI assistant",
      "Print or PDF a bill in seconds",
    ],
    modules: ["Invoices", "Products", "AI Assistant"],
  },
  {
    id: "wholesale",
    icon: Warehouse,
    tone: "indigo",
    title: "Wholesale & Distribution",
    tagline: "Bulk orders, credit customers and goods on the move.",
    before: ["Credit sales tracked in notebooks", "Partial payments easy to lose", "Separate paperwork for every dispatch"],
    points: [
      "Delivery challans with reference numbers and print",
      "Partial payments with balance due on every invoice",
      "Per-client outstanding and revenue totals",
      "Who-owes-money answers in one question",
    ],
    modules: ["Delivery Challans", "Payments", "Clients"],
  },
  {
    id: "services",
    icon: Briefcase,
    tone: "purple",
    title: "Agencies & Service Firms",
    tagline: "Bill for retainers and projects without spreadsheets.",
    before: ["Remembering every monthly retainer", "TDS deductions muddling the books", "Chasing clients for payment"],
    points: [
      "Recurring invoices created and emailed on schedule",
      "TDS deduction recorded with each payment",
      "Secure online payment links for every invoice",
      "Client-wise yearly reports",
    ],
    modules: ["Recurring Invoices", "Payments", "Reports"],
  },
  {
    id: "freelancers",
    icon: UserRound,
    tone: "emerald",
    title: "Freelancers & Consultants",
    tagline: "Look professional from your very first invoice.",
    before: ["Invoices made in a word processor", "Receipts scattered across email", "Scrambling at year end for your CA"],
    points: [
      "Free Starter plan to begin billing today",
      "GST-ready invoices with amount in words",
      "Expense tracking with receipt uploads",
      "Financial-year bill downloads for your CA",
    ],
    modules: ["Invoices", "Expenses", "Reports"],
  },
  {
    id: "manufacturing",
    icon: Factory,
    tone: "orange",
    title: "Manufacturers",
    tagline: "From purchase price to dispatch, in one place.",
    before: ["Costs and prices in different files", "Dispatch notes written separately", "GST split worked out at filing time"],
    points: [
      "Purchase price, SKU and price history per product",
      "Delivery challans for every dispatch",
      "GST breakdown across CGST, SGST and IGST",
      "Revenue trends month by month",
    ],
    modules: ["Products", "Delivery Challans", "Reports"],
  },
  {
    id: "subscriptions",
    icon: RefreshCcw,
    tone: "rose",
    title: "Subscription Businesses",
    tagline: "Repeat billing that runs itself.",
    before: ["Manually re-creating the same bill", "Missed billing dates", "No view of who has paid this cycle"],
    points: [
      "Flexible recurring frequencies and due dates",
      "Pause or resume a customer's billing anytime",
      "Automatic email delivery to clients",
      "Payment status across every cycle",
    ],
    modules: ["Recurring Invoices", "Payments", "Clients"],
  },
];

export const GOALS = [
  { icon: Wallet, tone: "emerald", title: "Get paid faster", desc: "Payment links, Razorpay checkout and clear balance-due tracking shorten the time to cash.", link: "/features#payments" },
  { icon: BadgePercent, tone: "purple", title: "Stay GST compliant", desc: "HSN-based tax, GST breakdowns and FY bill downloads keep filing simple.", link: "/features#invoicing" },
  { icon: Zap, tone: "amber", title: "Save hours every week", desc: "Recurring invoices, saved products and an AI assistant take the busywork away.", link: "/features#automation" },
  { icon: BarChart3, tone: "blue", title: "Know your numbers", desc: "A live dashboard, revenue charts and per-client totals show where you stand.", link: "/features#reports" },
];
