import { Link } from "react-router-dom";
import LegalLayout, { COMPANY, PRODUCT, Mail, List } from "./LegalLayout";

const A = ({ to, children }) => (
  <Link to={to} className="font-semibold text-blue-600 hover:underline">
    {children}
  </Link>
);

const SECTIONS = [
  {
    id: "agreement",
    title: "Agreement",
    body: (
      <p>
        These Terms and Conditions (&ldquo;Terms&rdquo;) govern your use of {PRODUCT}, a service provided by {COMPANY}. By creating an account or using {PRODUCT} you agree to these Terms and to our <A to="/privacy">Privacy Policy</A>. If you are using {PRODUCT} for a business, you confirm you are authorised to accept these Terms on its behalf.
      </p>
    ),
  },
  {
    id: "service",
    title: "The service",
    body: (
      <p>
        {PRODUCT} lets you create GST invoices, delivery challans and other documents, record payments and expenses, manage clients and products, collect payments online and view reports. We may add, change or remove features over time, and will give reasonable notice of changes that significantly reduce what your plan includes.
      </p>
    ),
  },
  {
    id: "account",
    title: "Your account",
    body: (
      <List
        items={[
          "You must be at least 18 and give accurate information when signing up.",
          "You are responsible for keeping your password safe and for everything done through your account, including by team members you invite.",
          "Tell us immediately at the address below if you suspect unauthorised access.",
        ]}
      />
    ),
  },
  {
    id: "plans",
    title: "Trial, plans and billing",
    body: (
      <>
        <List
          items={[
            "New accounts get a free trial. To keep using the app after the trial you set up autopay for a paid plan through Razorpay, by UPI or card mandate.",
            "A small one-time setup charge is collected when you authorise the mandate. Your first plan charge falls due when the trial ends.",
            "Plans renew automatically every month or year, depending on the billing cycle you choose, until you cancel.",
            "Prices are shown in Indian rupees. Applicable taxes are added as shown at checkout.",
            "If a renewal payment fails, your account keeps working for a short grace period while the charge is retried. If it still fails, access may be restricted until payment is made. Your data is not deleted because of a failed payment.",
          ]}
        />
        <p>
          Cancellations and refunds are covered by our <A to="/refund-policy">Refund &amp; Cancellation Policy</A>.
        </p>
      </>
    ),
  },
  {
    id: "your-data",
    title: "Your data",
    body: (
      <p>
        You own the data you put into {PRODUCT}. You give us permission to store and process it only to provide and improve the service. You can export a backup at any time from Settings. You are responsible for the legality of the data you enter, including personal data about your customers and employees.
      </p>
    ),
  },
  {
    id: "compliance",
    title: "Tax and compliance",
    body: (
      <p>
        {PRODUCT} helps you calculate GST and prepare documents, but it is not tax, legal or accounting advice. You are responsible for checking that your invoices, tax rates, HSN/SAC codes and filings are correct and comply with the law. Please consult a qualified professional, such as your chartered accountant, where needed.
      </p>
    ),
  },
  {
    id: "payments",
    title: "Payments from your customers",
    body: (
      <p>
        When your customers pay you through {PRODUCT}&apos;s payment links, the payment is processed by Razorpay under Razorpay&apos;s own terms. The sale is between you and your customer; you are responsible for delivering what you sold, for refunds you owe them, and for any disputes or chargebacks.
      </p>
    ),
  },
  {
    id: "ai",
    title: "AI Assistant",
    body: <p>The AI Assistant answers questions and drafts documents from your data. Its answers can be wrong or incomplete, so please review anything it produces before you rely on it or send it to a customer.</p>,
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>You agree not to:</p>
        <List
          items={[
            "Use the service for anything unlawful, fraudulent or to issue fake invoices.",
            "Try to access other businesses' data or break the service's security.",
            "Overload, reverse-engineer, copy or resell the service without our written permission.",
            "Upload malware or content that infringes someone else's rights.",
          ]}
        />
        <p>We may suspend or close accounts that break these rules.</p>
      </>
    ),
  },
  {
    id: "ip",
    title: "Our intellectual property",
    body: <p>The {PRODUCT} software, design, name and logo belong to {COMPANY}. These Terms give you a limited, non-transferable right to use the service while your account is active; they do not transfer any ownership to you.</p>,
  },
  {
    id: "availability",
    title: "Availability and warranties",
    body: <p>We work hard to keep {PRODUCT} available and accurate, but the service is provided &ldquo;as is&rdquo;. We do not guarantee it will be uninterrupted or error-free, and planned maintenance or third-party outages may occasionally affect it.</p>,
  },
  {
    id: "liability",
    title: "Limitation of liability",
    body: (
      <p>
        To the extent permitted by law, {COMPANY} is not liable for indirect or consequential losses such as lost profits, lost data or business interruption. Our total liability for any claim relating to the service is limited to the amount you paid us for {PRODUCT} in the 12 months before the claim.
      </p>
    ),
  },
  {
    id: "termination",
    title: "Ending your account",
    body: <p>You can stop using {PRODUCT} and cancel your plan at any time. We may suspend or end your account if you break these Terms or fail to pay. Before an account is closed we will, where reasonable, give you a chance to export your data.</p>,
  },
  {
    id: "law",
    title: "Governing law",
    body: <p>These Terms are governed by the laws of India. Any dispute will be subject to the jurisdiction of the courts where {COMPANY} has its registered office.</p>,
  },
  {
    id: "changes",
    title: "Changes to these Terms",
    body: <p>We may update these Terms. We will notify you of significant changes by email or in the app before they take effect. Continuing to use {PRODUCT} after that means you accept the updated Terms.</p>,
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Questions about these Terms? Email <Mail />.
      </p>
    ),
  },
];

export default function TermsPage() {
  return <LegalLayout title="Terms & Conditions" intro={`The rules for using ${PRODUCT}. Please read them carefully; they form an agreement between you and ${COMPANY}.`} sections={SECTIONS} />;
}
