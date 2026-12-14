// What the business's subscription plan allows: feature switches and usage
// limits set in Super Admin -> Subscription Plans. Accounts without a paid /
// trial plan (accounts from before subscriptions, or locked ones that the
// SubscriptionGate already blocks) are not limited here.
// firestore.rules enforces the inventory feature on priceLists (planAllows()).
import { planHasFeature, AVAILABLE_FEATURES } from "./planFeatures.js";

const SUBSCRIBED = ["active", "trialing", "past_due"];

// Pages that need a plan feature. Features with no page on the website
// (WhatsApp, API, CRM, multi-outlet POS) are not gated here.
export const FEATURE_ROUTES = {
  "/reports": "reports",
  "/manufacturing": "inventory",
  "/price-lists": "inventory",
};

// Usage limits: the collection counted and how a count maps to the limit.
// "offset" covers what exists without a document: the owner is a user and
// "Main Location" is a location.
export const LIMIT_RULES = {
  products: { collection: "products", offset: 0, noun: "products" },
  invoices: { collection: "invoices", offset: 0, noun: "invoices this month", monthly: true },
  branches: { collection: "godowns", offset: 1, noun: "locations" },
  users: { collection: "team", offset: 1, noun: "users" },
};
export const LIMITED_COLLECTIONS = Object.fromEntries(Object.entries(LIMIT_RULES).map(([key, r]) => [r.collection, key]));

const featureById = (id) => AVAILABLE_FEATURES.find((f) => f.id === id) || { id, name: id };
export const featureName = (id) => featureById(id).name;

const toLimit = (v) => {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) || n <= 0 || n >= 99999 ? Infinity : n;
};

/**
 * profile: users/{uid}; plan: subscriptionPlans/{billing.planId} (or null).
 * -> { gated, planName, has(featureId), limit(key) }
 */
export function entitlementsFor(profile, plan) {
  const billing = profile?.billing || {};
  const gated = Boolean(plan && billing.planId && SUBSCRIBED.includes(billing.status));
  const has = (id) => !gated || planHasFeature(plan, featureById(id));
  const limit = (key) => {
    if (!gated) return Infinity;
    // Without the multi-outlet feature only the main location is included.
    if (key === "branches" && !has("multiBranch")) return 1;
    return toLimit(plan.limits?.[key]);
  };
  return { gated, planName: plan?.name || billing.planName || "", has, limit };
}

// Message when adding one more would go over the limit, else null.
export function limitViolation(ent, key, existingDocs) {
  const max = ent.limit(key);
  if (max === Infinity) return null;
  const rule = LIMIT_RULES[key];
  if (existingDocs + rule.offset + 1 <= max) return null;
  return `Your ${ent.planName || "current"} plan allows ${max} ${rule.noun}. Upgrade your plan on the Billing page to add more.`;
}

export const startOfMonth = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), 1);
