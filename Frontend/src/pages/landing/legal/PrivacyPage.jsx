import LegalLayout, { COMPANY, PRODUCT, Mail, List } from "./LegalLayout";

const SECTIONS = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <p>
        {PRODUCT} is a GST billing and invoicing service operated by {COMPANY} (&ldquo;we&rdquo;, &ldquo;us&rdquo;, &ldquo;our&rdquo;). This policy explains what personal data we collect when you use our website and app, why we collect it, and the choices you have. By using {PRODUCT} you agree to this policy.
      </p>
    ),
  },
  {
    id: "what-we-collect",
    title: "Information we collect",
    body: (
      <>
        <p>
          <strong className="text-slate-900">Account details.</strong> Your email address and password when you sign up. Passwords are handled by Firebase Authentication; we never see or store them in plain text.
        </p>
        <p>
          <strong className="text-slate-900">Business details.</strong> Your company name, address, GSTIN, PAN, phone number, bank and UPI details, logo and signature that you add to appear on your invoices.
        </p>
        <p>
          <strong className="text-slate-900">Billing records.</strong> The invoices, delivery challans, quotations, clients, products, payments, expenses, payroll and other records you create. These may include personal data about your own customers and employees, such as names, addresses, phone numbers and GST numbers.
        </p>
        <p>
          <strong className="text-slate-900">Payment information.</strong> When you or your customers pay through {PRODUCT}, payments are processed by Razorpay. We receive the payment status, amount and reference IDs; we do not receive or store full card numbers, UPI PINs or net-banking passwords.
        </p>
        <p>
          <strong className="text-slate-900">Usage and technical data.</strong> Basic logs such as sign-in times, IP address, browser type and actions taken in the app, used for security and troubleshooting.
        </p>
        <p>
          <strong className="text-slate-900">Messages to us.</strong> Anything you send through our contact form or by email.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use",
    title: "How we use your information",
    body: (
      <List
        items={[
          "To create and secure your account and keep you signed in.",
          "To provide the service: generate invoices and PDFs, calculate GST, record payments, send recurring invoices and reminders, and produce reports.",
          "To process subscription payments and payments your customers make on your invoices.",
          "To answer questions you ask the AI Assistant about your own billing data.",
          "To reply to support and sales requests.",
          "To detect fraud and abuse and to keep the service secure.",
          "To meet our legal, tax and accounting obligations.",
        ]}
      />
    ),
  },
  {
    id: "your-customers",
    title: "Data about your customers",
    body: (
      <p>
        When you store details of your own clients, suppliers or employees in {PRODUCT}, you decide what is collected and why. For that data you are responsible for having a lawful reason to process it and for informing those people, and we process it only on your instructions to provide the service.
      </p>
    ),
  },
  {
    id: "sharing",
    title: "Who we share it with",
    body: (
      <>
        <p>We do not sell your personal data. We share it only with service providers who help us run {PRODUCT}, under obligations to protect it:</p>
        <List
          items={[
            "Google Firebase, for sign-in, database, file storage and hosting.",
            "Razorpay, for processing payments.",
            "Our email provider, for sending invoices, receipts and account emails.",
            "Our AI service provider, for answering AI Assistant questions; only the data needed to answer the question is sent.",
          ]}
        />
        <p>We may also disclose information if required by law, a court order or a government authority, or to protect our rights and the safety of our users.</p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and local storage",
    body: (
      <p>
        {PRODUCT} uses your browser&apos;s storage only for things that make the app work: keeping you signed in, remembering your settings and caching data so pages load quickly. We do not use advertising or third-party tracking cookies. Clearing your browser data will sign you out.
      </p>
    ),
  },
  {
    id: "security",
    title: "How we protect it",
    body: (
      <p>
        Data is encrypted in transit (HTTPS) and stored on Google Cloud infrastructure. Access to each business&apos;s data is restricted by security rules to that business&apos;s own users. No system is perfectly secure, so please use a strong password and keep it private.
      </p>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <p>
        We keep your data for as long as your account is active. You can export a backup at any time from Settings. If you close your account, we delete or anonymise your data within a reasonable period, except where we must keep records longer to meet tax, accounting or other legal requirements.
      </p>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights",
    body: (
      <>
        <p>Subject to applicable law, including India&apos;s Digital Personal Data Protection Act, 2023, you can:</p>
        <List
          items={[
            "Access the personal data we hold about you.",
            "Correct inaccurate or incomplete data; most of it you can edit yourself in the app.",
            "Ask us to delete your data.",
            "Withdraw consent where we rely on it.",
            "Raise a grievance with us, and if unresolved, with the Data Protection Board of India.",
          ]}
        />
        <p>
          To exercise any of these, email <Mail />.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: <p>{PRODUCT} is a business tool and is not meant for anyone under 18. We do not knowingly collect data from children.</p>,
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: <p>We may update this policy from time to time. When we make significant changes we will tell you by email or in the app. The date at the top shows when it was last changed.</p>,
  },
  {
    id: "contact",
    title: "Contact and grievances",
    body: (
      <p>
        For any privacy question or complaint, contact our grievance officer at <Mail />. We aim to respond within 30 days.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return <LegalLayout title="Privacy Policy" intro={`How ${PRODUCT} collects, uses and protects your information, and the choices you have.`} sections={SECTIONS} />;
}
