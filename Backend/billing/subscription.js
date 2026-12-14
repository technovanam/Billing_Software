// Free trial + autopay for business accounts (Razorpay Subscriptions).
//
// New sign-ups get billingModel "trial" and a TRIAL_DAYS trial counted from
// users/{uid}.createdAt (firestore.rules pins that to server time). To start
// using the app the owner sets up autopay: a Razorpay subscription whose first
// charge is due when the trial ends, plus a SETUP_FEE_RUPEES add-on that is
// collected straight away while the UPI / card mandate is authorised.
// Razorpay then charges the plan price every cycle by itself; its webhooks keep
// users/{uid}.billing in step. firestore.rules hasAccess() reads billing.status.
const crypto = require('crypto');

const TRIAL_DAYS = 3;
const SETUP_FEE_RUPEES = 2;
// A failed renewal keeps working this long past the paid period while
// Razorpay retries the charge (dunning), like Zoho Billing's grace period.
const GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
// Razorpay needs start_at a little in the future.
const MIN_START_LEAD_MS = 15 * 60 * 1000;

const CYCLES = {
  monthly: { period: 'monthly', totalCount: 120, priceOf: (p) => Number(p.monthlyPrice || p.price || 0) },
  yearly: { period: 'yearly', totalCount: 10, priceOf: (p) => Number(p.annualPrice || 0) },
};

class BillingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const toMillis = (v) => {
  if (!v) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v === 'number') return v;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
};

function trialEndsAt(profile) {
  const created = toMillis(profile?.createdAt);
  return created == null ? null : created + TRIAL_DAYS * DAY_MS;
}

function verifySubscriptionSignature({ paymentId, subscriptionId, signature, secret }) {
  if (!paymentId || !subscriptionId || !signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${paymentId}|${subscriptionId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Razorpay subscription webhook -> billing patch for users/{uid}. Returns null
// for events that do not change anything.
const STATUS_BY_EVENT = {
  'subscription.authenticated': 'trialing',
  'subscription.activated': 'active',
  'subscription.charged': 'active',
  'subscription.resumed': 'active',
  'subscription.updated': null, // plan change: status taken from the subscription
  'subscription.pending': 'past_due',
  'subscription.halted': 'halted',
  'subscription.paused': 'halted',
  'subscription.cancelled': 'cancelled',
  'subscription.completed': 'cancelled',
};
const STATUS_BY_RAZORPAY = { authenticated: 'trialing', active: 'active', pending: 'past_due', halted: 'halted', paused: 'halted', cancelled: 'cancelled', completed: 'cancelled', expired: 'cancelled' };

function billingPatchFor(eventName, sub, current = {}) {
  if (!(eventName in STATUS_BY_EVENT) || !sub?.id) return null;
  const status = STATUS_BY_EVENT[eventName] || STATUS_BY_RAZORPAY[sub.status];
  if (!status) return null;
  if (current.subscriptionId && current.subscriptionId !== sub.id) return null; // an older, replaced subscription
  // Webhooks can arrive out of order: never step back from active to trialing,
  // and a cancelled subscription never comes back (Razorpay: terminal state).
  if (status === 'trialing' && current.status === 'active') return null;
  if (current.status === 'cancelled' && current.subscriptionId === sub.id && status !== 'cancelled') return null;
  const patch = { status, subscriptionId: sub.id, razorpayStatus: sub.status || '' };
  if (sub.current_end) patch.currentPeriodEnd = sub.current_end * 1000;
  if (sub.charge_at) patch.nextChargeAt = sub.charge_at * 1000;
  // A scheduled downgrade / upgrade took effect.
  const change = current.scheduledChange;
  if (change && sub.plan_id && sub.plan_id === change.razorpayPlanId) {
    Object.assign(patch, { planId: change.planId, planName: change.planName, amount: change.amount, cycle: change.cycle, razorpayPlanId: change.razorpayPlanId, scheduledChange: null });
  }
  return patch;
}

// What the super admin lists show (users.status / subscriptionExpiry, also
// read by processSubscriptions in server.js). A suspension by a platform admin
// is never lifted by a payment; only an admin lifts it.
function profileFieldsFor(billing, planName, current = {}) {
  let out;
  if (billing.status === 'active') {
    out = { status: 'Active', planName: planName || 'Paid' };
    if (billing.currentPeriodEnd) out.subscriptionExpiry = new Date(billing.currentPeriodEnd).toISOString();
  } else if (billing.status === 'trialing') out = { status: 'Trial', planName: planName || 'Free Trial' };
  else if (billing.status === 'past_due') out = { status: 'Past Due' };
  else out = { status: 'Expired' };
  if (current.status === 'Suspended') delete out.status;
  return out;
}

// Plans compared per month, so monthly <-> yearly changes rank correctly.
const monthlyEquivalent = (amount, cycle) => (cycle === 'yearly' ? Number(amount || 0) / 12 : Number(amount || 0));

/**
 * deps: { razorpay, db, keyId, keySecret, verifyAuth(req) -> { uid, email }, now(), serverTimestamp() }
 */
function createBillingRouter(deps) {
  const express = require('express');
  const router = express.Router();
  const now = deps.now || Date.now;
  const stamp = deps.serverTimestamp || (() => new Date());

  const handle = (fn) => async (req, res) => {
    try {
      const identity = await deps.verifyAuth(req);
      res.json(await fn(identity, req.body || {}));
    } catch (err) {
      const status = err.status || err.statusCode || 500;
      if (status >= 500) console.error('Billing error:', err);
      res.status(status).json({ error: err.error?.description || err.message || 'Billing request failed' });
    }
  };

  async function loadProfile(uid) {
    const ref = deps.db.collection('users').doc(uid);
    const snap = await ref.get();
    if (!snap.exists) throw new BillingError(404, 'Business profile not found. Finish sign-up first.');
    return { ref, data: snap.data() };
  }

  // Razorpay plan for this plan + cycle + price, created once and remembered.
  async function razorpayPlanFor(planRef, plan, cycleKey) {
    const cycle = CYCLES[cycleKey];
    const price = cycle.priceOf(plan);
    if (!(price >= 1)) throw new BillingError(400, `The ${plan.name || 'selected'} plan has no ${cycleKey} price set.`);
    const cacheKey = `${cycleKey}_${Math.round(price * 100)}`;
    const cached = plan.razorpayPlans?.[cacheKey];
    if (cached) return { id: cached, price };
    const created = await deps.razorpay.plans.create({
      period: cycle.period,
      interval: 1,
      item: { name: `Bill AI ${plan.name || 'Plan'} (${cycleKey})`, amount: Math.round(price * 100), currency: 'INR' },
      notes: { planId: planRef.id },
    });
    await planRef.set({ razorpayPlans: { [cacheKey]: created.id } }, { merge: true });
    return { id: created.id, price };
  }

  async function loadPlan(planId) {
    if (!planId) throw new BillingError(400, 'Choose a plan.');
    const planRef = deps.db.collection('subscriptionPlans').doc(String(planId));
    const planSnap = await planRef.get();
    if (!planSnap.exists || (planSnap.data().status && planSnap.data().status !== 'Active')) {
      throw new BillingError(400, 'That plan is not available.');
    }
    return { planRef, plan: planSnap.data() };
  }

  // Subscriptions this account had before the current one (for invoice history).
  const previousIds = (billing) => [billing.subscriptionId, ...(billing.previousSubscriptionIds || [])]
    .filter(Boolean).filter((id, i, all) => all.indexOf(id) === i).slice(0, 10);

  router.post('/subscribe', handle(async (identity, body) => {
    const cycleKey = body.cycle === 'yearly' ? 'yearly' : 'monthly';
    const { ref, data } = await loadProfile(identity.uid);
    const billing = data.billing || {};
    if (['active', 'trialing', 'past_due'].includes(billing.status)) {
      throw new BillingError(409, 'Autopay is already set up for this account. Use Change plan instead.');
    }

    const { planRef, plan } = await loadPlan(body.planId);
    const rzPlan = await razorpayPlanFor(planRef, plan, cycleKey);

    // In trial: first charge when the trial ends, ₹2 now to authorise the
    // mandate. Trial over (or legacy account): first charge now.
    const trialEnd = data.billingModel === 'trial' ? trialEndsAt(data) : null;
    const options = {
      plan_id: rzPlan.id,
      total_count: CYCLES[cycleKey].totalCount,
      quantity: 1,
      customer_notify: 1,
      notes: { uid: identity.uid, planId: planRef.id, cycle: cycleKey },
    };
    let setupFee = 0;
    if (trialEnd && trialEnd > now()) {
      options.start_at = Math.floor(Math.max(trialEnd, now() + MIN_START_LEAD_MS) / 1000);
      options.addons = [{ item: { name: 'Account verification', amount: SETUP_FEE_RUPEES * 100, currency: 'INR' } }];
      setupFee = SETUP_FEE_RUPEES;
    }
    const sub = await deps.razorpay.subscriptions.create(options);

    // billing is replaced as a whole: nothing from the previous subscription
    // (cancelAtPeriodEnd, scheduledChange, period end) carries over.
    const pending = {
      status: 'pending',
      subscriptionId: sub.id,
      previousSubscriptionIds: previousIds(billing).filter((id) => id !== sub.id),
      planId: planRef.id,
      planName: plan.name || '',
      cycle: cycleKey,
      amount: rzPlan.price,
      razorpayPlanId: rzPlan.id,
      firstChargeAt: options.start_at ? options.start_at * 1000 : null,
      startedAt: now(),
      updatedAt: stamp(),
    };
    await ref.update({ billing: pending });

    return { subscriptionId: sub.id, keyId: deps.keyId, setupFee, amount: rzPlan.price, cycle: cycleKey, planName: plan.name || '', firstChargeAt: options.start_at ? options.start_at * 1000 : null };
  }));

  // Checkout success handler. The webhook says the same thing; whichever
  // arrives first updates the account.
  router.post('/verify', handle(async (identity, body) => {
    const { razorpay_payment_id: paymentId, razorpay_subscription_id: subscriptionId, razorpay_signature: signature } = body;
    if (!verifySubscriptionSignature({ paymentId, subscriptionId, signature, secret: deps.keySecret })) {
      throw new BillingError(400, 'Payment could not be verified.');
    }
    const { ref, data } = await loadProfile(identity.uid);
    const billing = data.billing || {};
    if (billing.subscriptionId !== subscriptionId) throw new BillingError(400, 'This payment is for a different subscription.');
    const sub = await deps.razorpay.subscriptions.fetch(subscriptionId);
    const status = sub.status === 'active' ? 'active' : 'trialing';
    const next = { ...billing, status, razorpayStatus: sub.status || '', setupPaymentId: paymentId, updatedAt: stamp() };
    if (sub.current_end) next.currentPeriodEnd = sub.current_end * 1000;
    if (billing.status === 'active') next.status = 'active';
    await ref.set({ billing: next, ...profileFieldsFor(next, billing.planName, data) }, { merge: true });
    return { status: next.status };
  }));

  router.post('/cancel', handle(async (identity) => {
    const { ref, data } = await loadProfile(identity.uid);
    const billing = data.billing || {};
    if (!billing.subscriptionId || ['cancelled', 'halted'].includes(billing.status)) {
      throw new BillingError(400, 'There is no autopay to cancel.');
    }
    if (billing.cancelAtPeriodEnd) throw new BillingError(400, 'This subscription is already set to end.');
    // Paid: stop at the end of the period already paid for. Trial / pending /
    // past due: cancel now, nothing more is charged.
    const atCycleEnd = billing.status === 'active';
    await deps.razorpay.subscriptions.cancel(billing.subscriptionId, atCycleEnd);
    const next = atCycleEnd
      ? { ...billing, cancelAtPeriodEnd: true, scheduledChange: null, updatedAt: stamp() }
      : { ...billing, status: 'cancelled', scheduledChange: null, updatedAt: stamp() };
    await ref.set({ billing: next }, { merge: true });
    return { status: next.status, cancelAtPeriodEnd: !!next.cancelAtPeriodEnd };
  }));

  // Upgrade or downgrade a paid subscription, Zoho Billing style: an upgrade
  // starts now, a downgrade at the next renewal (so the period already paid for
  // keeps its features). Razorpay allows this for card mandates; for UPI
  // autopay it refuses and its message is shown to the owner.
  router.post('/change-plan', handle(async (identity, body) => {
    const cycleKey = body.cycle === 'yearly' ? 'yearly' : 'monthly';
    const { ref, data } = await loadProfile(identity.uid);
    const billing = data.billing || {};
    if (billing.status === 'trialing') {
      throw new BillingError(400, 'You can change plans after the first payment. To switch now, cancel the trial autopay and subscribe to the other plan.');
    }
    if (billing.status !== 'active' || !billing.subscriptionId) throw new BillingError(400, 'There is no active subscription to change.');
    if (billing.cancelAtPeriodEnd) throw new BillingError(400, 'This subscription is set to end. Subscribe again once it ends.');

    const { planRef, plan } = await loadPlan(body.planId);
    if (planRef.id === billing.planId && cycleKey === (billing.cycle || 'monthly')) throw new BillingError(400, 'You are already on this plan.');
    const rzPlan = await razorpayPlanFor(planRef, plan, cycleKey);
    const upgrade = monthlyEquivalent(rzPlan.price, cycleKey) > monthlyEquivalent(billing.amount, billing.cycle);
    const when = upgrade ? 'now' : 'cycle_end';

    await deps.razorpay.subscriptions.update(billing.subscriptionId, {
      plan_id: rzPlan.id,
      schedule_change_at: when,
      remaining_count: CYCLES[cycleKey].totalCount,
      customer_notify: 1,
    });

    const target = { planId: planRef.id, planName: plan.name || '', amount: rzPlan.price, cycle: cycleKey, razorpayPlanId: rzPlan.id };
    const next = when === 'now'
      ? { ...billing, ...target, scheduledChange: null, updatedAt: stamp() }
      : { ...billing, scheduledChange: { ...target, at: billing.currentPeriodEnd || null }, updatedAt: stamp() };
    await ref.set({ billing: next, ...(when === 'now' ? profileFieldsFor(next, next.planName, data) : {}) }, { merge: true });
    return { when, planName: target.planName, amount: target.amount, cycle: cycleKey, effectiveAt: when === 'now' ? now() : billing.currentPeriodEnd || null };
  }));

  router.post('/cancel-change', handle(async (identity) => {
    const { ref, data } = await loadProfile(identity.uid);
    const billing = data.billing || {};
    if (!billing.scheduledChange || !billing.subscriptionId) throw new BillingError(400, 'There is no scheduled plan change.');
    await deps.razorpay.subscriptions.cancelScheduledChanges(billing.subscriptionId);
    await ref.set({ billing: { ...billing, scheduledChange: null, updatedAt: stamp() } }, { merge: true });
    return { ok: true };
  }));

  // Invoices Razorpay raised for this account's subscriptions (newest first),
  // each with Razorpay's hosted invoice page for viewing / downloading.
  router.get('/invoices', handle(async (identity) => {
    const { data } = await loadProfile(identity.uid);
    const ids = previousIds(data.billing || {});
    const lists = await Promise.all(ids.map((id) => deps.razorpay.invoices.all({ subscription_id: id, count: 100 })
      .then((r) => r.items || [])
      .catch((err) => { console.warn(`Invoices for ${id} unavailable:`, err.error?.description || err.message); return []; })));
    const ms = (s) => (s ? s * 1000 : null);
    const invoices = lists.flat().map((inv) => ({
      id: inv.id,
      number: inv.invoice_number || inv.id,
      date: ms(inv.paid_at || inv.issued_at || inv.created_at),
      amount: Number(inv.amount || 0) / 100,
      amountPaid: Number(inv.amount_paid || 0) / 100,
      status: inv.status || '',
      url: inv.short_url || '',
      periodStart: ms(inv.billing_start),
      periodEnd: ms(inv.billing_end),
      description: inv.line_items?.[0]?.name || inv.description || '',
      subscriptionId: inv.subscription_id || '',
    })).sort((a, b) => (b.date || 0) - (a.date || 0));
    return { invoices };
  }));

  return router;
}

// Called from the Razorpay webhook in server.js (signature already checked).
async function applySubscriptionEvent(db, event, { serverTimestamp = () => new Date() } = {}) {
  const sub = event?.payload?.subscription?.entity;
  if (!sub || !(event.event in STATUS_BY_EVENT)) return false;
  const uid = sub.notes?.uid;
  if (!uid) return false;
  const ref = db.collection('users').doc(String(uid));
  const snap = await ref.get();
  if (!snap.exists) return false;
  const billing = snap.data().billing || {};
  const patch = billingPatchFor(event.event, sub, billing);
  if (!patch) return false;
  const next = { ...billing, ...patch, updatedAt: serverTimestamp() };
  // Razorpay closed the subscription: a "cancel at period end" has happened.
  if (next.status === 'cancelled') next.cancelAtPeriodEnd = false;
  await ref.set({ billing: next, ...profileFieldsFor(next, next.planName, snap.data()) }, { merge: true });
  return true;
}

module.exports = {
  TRIAL_DAYS,
  SETUP_FEE_RUPEES,
  GRACE_DAYS,
  BillingError,
  trialEndsAt,
  verifySubscriptionSignature,
  billingPatchFor,
  profileFieldsFor,
  monthlyEquivalent,
  createBillingRouter,
  applySubscriptionEvent,
};
