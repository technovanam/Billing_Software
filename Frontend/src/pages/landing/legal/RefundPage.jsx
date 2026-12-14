import LegalLayout, { PRODUCT, Mail, List } from "./LegalLayout";

const SECTIONS = [
  {
    id: "trial",
    title: "Free trial",
    body: <p>Every new account starts with a free trial so you can try {PRODUCT} before paying. If you cancel your autopay before the trial ends, you will not be charged for a plan.</p>,
  },
  {
    id: "cancelling",
    title: "Cancelling your plan",
    body: (
      <>
        <p>You can cancel at any time from the Billing page in the app, or by writing to us. When you cancel:</p>
        <List
          items={[
            "Autopay stops and you will not be charged for the next billing cycle.",
            "You keep full access until the end of the period you have already paid for.",
            "Your data stays available to export. You can come back and subscribe again later.",
          ]}
        />
      </>
    ),
  },
  {
    id: "refunds",
    title: "Refunds",
    body: (
      <>
        <p>Plans are paid in advance for each month or year. We do not refund the unused part of a billing period after cancellation, and the one-time setup charge collected when you authorise autopay is not refundable.</p>
        <p>We will refund you in full if:</p>
        <List
          items={[
            "You were charged twice for the same period.",
            "You were charged after you had cancelled.",
            "You were charged an amount different from the price shown when you subscribed.",
          ]}
        />
        <p>
          To request a refund, email <Mail /> within 7 days of the charge with your registered email address and the payment reference.
        </p>
      </>
    ),
  },
  {
    id: "processing",
    title: "How refunds are paid",
    body: <p>Approved refunds go back to the original payment method through Razorpay. We process them within 5–7 working days of approval; your bank or card issuer may take a few more days to show the money in your account.</p>,
  },
  {
    id: "plan-changes",
    title: "Upgrades and downgrades",
    body: <p>You can switch plans or billing cycles from the Billing page in the app. Changes take effect from your next billing cycle, and the new price is charged from then on.</p>,
  },
  {
    id: "delivery",
    title: "Delivery of the service",
    body: <p>{PRODUCT} is an online software service; nothing is shipped. Your account and plan are available as soon as sign-up or payment is complete, and you can use them from any modern browser.</p>,
  },
  {
    id: "customer-payments",
    title: "Payments to your business",
    body: <p>This policy covers what you pay us for {PRODUCT}. Refunds for payments your own customers make on your invoices are decided by you and handled between you and your customer.</p>,
  },
];

export default function RefundPage() {
  return <LegalLayout title="Refund & Cancellation" intro={`How cancelling your ${PRODUCT} plan works, and when you can get a refund.`} sections={SECTIONS} />;
}
