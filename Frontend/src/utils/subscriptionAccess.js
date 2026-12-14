// Free trial + autopay access, the browser side of hasAccess() in
// firestore.rules (keep the two in step). Backend: Backend/billing/subscription.js.
export const TRIAL_DAYS = 3;
export const SETUP_FEE_RUPEES = 2;
// A failed renewal keeps working this long after the paid period while
// Razorpay retries the charge (GRACE_DAYS in Backend/billing/subscription.js).
export const GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
// Autopay set up: Razorpay may take a while to collect the first charge.
const FIRST_CHARGE_GRACE_MS = DAY_MS;

const toMillis = (v) => {
  if (!v) return null;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (typeof v === "number") return v;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
};

/**
 * state:
 *   "legacy"    account from before trials; not gated here
 *   "active"    paid subscription
 *   "trial"     in the free trial with autopay set up
 *   "past_due"  renewal failed, Razorpay is retrying; usable until graceEndsAt
 *   "setup"     in the trial, autopay not set up yet (app locked until it is)
 *   "expired"   trial over / payment failed / cancelled (app locked)
 *   "suspended" suspended by a platform admin (app locked)
 */
export function getAccess(profile, now = Date.now()) {
  if (!profile || profile.billingModel !== "trial") return { state: "legacy", allowed: true };
  const billing = profile.billing || {};
  const created = toMillis(profile.createdAt) ?? now;
  const trialEndsAt = created + TRIAL_DAYS * DAY_MS;
  const daysLeft = Math.max(0, Math.ceil((trialEndsAt - now) / DAY_MS));
  const base = { trialEndsAt, daysLeft, billing };

  if (profile.status === "Suspended") return { ...base, state: "suspended", allowed: false };
  if (billing.status === "active") return { ...base, state: "active", allowed: true };
  if (billing.status === "past_due") {
    const graceEndsAt = Number(billing.currentPeriodEnd || 0) + GRACE_DAYS * DAY_MS;
    if (now < graceEndsAt) return { ...base, state: "past_due", allowed: true, graceEndsAt };
  }
  if (billing.status === "trialing" && now < trialEndsAt + FIRST_CHARGE_GRACE_MS) {
    return { ...base, state: "trial", allowed: true, chargePending: now >= trialEndsAt };
  }
  if (billing.status === "cancelled" && now < trialEndsAt) return { ...base, state: "trial", allowed: true, cancelled: true };
  if (now < trialEndsAt) return { ...base, state: "setup", allowed: false };
  return { ...base, state: "expired", allowed: false, reason: billing.status || "" };
}
