const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const {
  TRIAL_DAYS, SETUP_FEE_RUPEES, trialEndsAt, verifySubscriptionSignature,
  billingPatchFor, createBillingRouter, applySubscriptionEvent,
} = require('../../billing/subscription');

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 9, 8, 6, 0, 0);

// Minimal Firestore: collection(name).doc(id).get/set(merge).
function fakeDb(seed = {}) {
  const store = new Map(Object.entries(seed));
  const merge = (a, b) => {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) {
      out[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' ? merge(a[k], v) : v;
    }
    return out;
  };
  return {
    store,
    collection: (name) => ({
      doc: (id) => {
        const key = `${name}/${id}`;
        return {
          id,
          get: async () => ({ exists: store.has(key), data: () => store.get(key) }),
          set: async (data, opts) => { store.set(key, opts?.merge ? merge(store.get(key) || {}, data) : data); },
          // Firestore update(): top-level fields are replaced, not merged.
          update: async (data) => { store.set(key, { ...store.get(key), ...data }); },
        };
      },
    }),
  };
}

function fakeRazorpay() {
  const calls = { plans: [], subs: [], cancels: [], updates: [], unschedules: [], invoiceQueries: [] };
  return {
    calls,
    plans: { create: async (o) => { calls.plans.push(o); return { id: `plan_${calls.plans.length}` }; } },
    subscriptions: {
      create: async (o) => { calls.subs.push(o); return { id: `sub_${calls.subs.length}`, status: 'created' }; },
      fetch: async (id) => ({ id, status: 'authenticated', current_end: null }),
      cancel: async (id, atEnd) => { calls.cancels.push({ id, atEnd }); return { id }; },
      update: async (id, o) => { calls.updates.push({ id, ...o }); return { id }; },
      cancelScheduledChanges: async (id) => { calls.unschedules.push(id); return { id }; },
    },
    invoices: {
      all: async (q) => {
        calls.invoiceQueries.push(q);
        if (q.subscription_id === 'sub_broken') throw new Error('boom');
        return { items: [{ id: `inv_${q.subscription_id}`, subscription_id: q.subscription_id, amount: 49900, amount_paid: 49900, status: 'paid', short_url: 'https://rzp.io/i/x', paid_at: q.subscription_id === 'sub_new' ? 2000 : 1000 }] };
      },
    },
  };
}

const SECRET = 'rzp_secret';
const sign = (paymentId, subscriptionId) => crypto.createHmac('sha256', SECRET).update(`${paymentId}|${subscriptionId}`).digest('hex');

async function withServer(deps, fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/billing', createBillingRouter({
    keyId: 'rzp_key', keySecret: SECRET, now: () => NOW,
    verifyAuth: async (req) => {
      if (!req.headers.authorization) throw Object.assign(new Error('Sign in required.'), { status: 401 });
      return { uid: req.headers.authorization.replace('Bearer ', '') };
    },
    ...deps,
  }));
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/api/billing`;
  const post = async (path, body, uid = 'u1', method = 'POST') => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(uid ? { authorization: `Bearer ${uid}` } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });
    return { status: res.status, body: await res.json() };
  };
  try { await fn(post); } finally { server.close(); }
}

const plan = { name: 'Starter', monthlyPrice: 499, annualPrice: 4990, status: 'Active' };

test('trial is 3 days from createdAt', () => {
  assert.equal(TRIAL_DAYS, 3);
  assert.equal(trialEndsAt({ createdAt: { toMillis: () => NOW } }), NOW + 3 * DAY);
  assert.equal(trialEndsAt({}), null);
});

test('subscribe in trial: first charge at trial end, ₹2 add-on now, plan created once', async () => {
  const db = fakeDb({
    'users/u1': { billingModel: 'trial', createdAt: NOW - DAY },
    'subscriptionPlans/starter': plan,
  });
  const razorpay = fakeRazorpay();
  await withServer({ db, razorpay }, async (post) => {
    const res = await post('/subscribe', { planId: 'starter' });
    assert.equal(res.status, 200);
    assert.equal(res.body.setupFee, SETUP_FEE_RUPEES);
    assert.equal(res.body.keyId, 'rzp_key');
    const opts = razorpay.calls.subs[0];
    assert.equal(opts.start_at, Math.floor((NOW + 2 * DAY) / 1000));
    assert.deepEqual(opts.addons, [{ item: { name: 'Account verification', amount: 200, currency: 'INR' } }]);
    assert.equal(opts.notes.uid, 'u1');
    assert.equal(razorpay.calls.plans[0].item.amount, 49900);
    assert.equal(db.store.get('users/u1').billing.status, 'pending');
    assert.equal(db.store.get('subscriptionPlans/starter').razorpayPlans.monthly_49900, 'plan_1');

    // Retrying (checkout closed) reuses the Razorpay plan.
    await post('/subscribe', { planId: 'starter' });
    assert.equal(razorpay.calls.plans.length, 1);
    assert.equal(db.store.get('users/u1').billing.subscriptionId, 'sub_2');
  });
});

test('subscribe after the trial charges now, without the ₹2 add-on', async () => {
  const db = fakeDb({ 'users/u1': { billingModel: 'trial', createdAt: NOW - 5 * DAY }, 'subscriptionPlans/starter': plan });
  const razorpay = fakeRazorpay();
  await withServer({ db, razorpay }, async (post) => {
    const res = await post('/subscribe', { planId: 'starter', cycle: 'yearly' });
    assert.equal(res.status, 200);
    assert.equal(res.body.setupFee, 0);
    assert.equal(razorpay.calls.subs[0].start_at, undefined);
    assert.equal(razorpay.calls.subs[0].addons, undefined);
    assert.equal(razorpay.calls.plans[0].period, 'yearly');
  });
});

test('subscribe refuses: no auth, no price, inactive plan, already set up', async () => {
  const db = fakeDb({
    'users/u1': { billingModel: 'trial', createdAt: NOW },
    'users/u2': { billingModel: 'trial', createdAt: NOW, billing: { status: 'trialing' } },
    'subscriptionPlans/free': { name: 'Free', monthlyPrice: 0, status: 'Active' },
    'subscriptionPlans/old': { ...plan, status: 'Archived' },
    'subscriptionPlans/starter': plan,
  });
  await withServer({ db, razorpay: fakeRazorpay() }, async (post) => {
    assert.equal((await post('/subscribe', { planId: 'starter' }, null)).status, 401);
    assert.equal((await post('/subscribe', { planId: 'free' })).status, 400);
    assert.equal((await post('/subscribe', { planId: 'old' })).status, 400);
    assert.equal((await post('/subscribe', { planId: 'starter' }, 'u2')).status, 409);
  });
});

test('verify checks the Razorpay signature and the subscription id', async () => {
  const db = fakeDb({ 'users/u1': { billingModel: 'trial', createdAt: NOW, billing: { status: 'pending', subscriptionId: 'sub_9', planName: 'Starter' } } });
  await withServer({ db, razorpay: fakeRazorpay() }, async (post) => {
    const bad = await post('/verify', { razorpay_payment_id: 'pay_1', razorpay_subscription_id: 'sub_9', razorpay_signature: 'nope' });
    assert.equal(bad.status, 400);
    const other = await post('/verify', { razorpay_payment_id: 'pay_1', razorpay_subscription_id: 'sub_x', razorpay_signature: sign('pay_1', 'sub_x') });
    assert.equal(other.status, 400);
    const ok = await post('/verify', { razorpay_payment_id: 'pay_1', razorpay_subscription_id: 'sub_9', razorpay_signature: sign('pay_1', 'sub_9') });
    assert.equal(ok.status, 200);
    const u = db.store.get('users/u1');
    assert.equal(u.billing.status, 'trialing');
    assert.equal(u.status, 'Trial');
    assert.equal(u.planName, 'Starter');
  });
});

test('cancel: in trial stops now, when paid stops at period end', async () => {
  const db = fakeDb({
    'users/u1': { billing: { status: 'trialing', subscriptionId: 'sub_1' } },
    'users/u2': { billing: { status: 'active', subscriptionId: 'sub_2' } },
    'users/u3': { billing: { status: 'cancelled', subscriptionId: 'sub_3' } },
  });
  const razorpay = fakeRazorpay();
  await withServer({ db, razorpay }, async (post) => {
    assert.equal((await post('/cancel', {}, 'u1')).body.status, 'cancelled');
    const paid = await post('/cancel', {}, 'u2');
    assert.equal(paid.body.status, 'active');
    assert.equal(paid.body.cancelAtPeriodEnd, true);
    assert.equal((await post('/cancel', {}, 'u3')).status, 400);
    assert.deepEqual(razorpay.calls.cancels, [{ id: 'sub_1', atEnd: false }, { id: 'sub_2', atEnd: true }]);
  });
});

test('webhooks move the account through trial -> active -> halted', async () => {
  const db = fakeDb({ 'users/u1': { billing: { status: 'pending', subscriptionId: 'sub_1', planName: 'Starter' } } });
  const ev = (event, extra = {}) => ({ event, payload: { subscription: { entity: { id: 'sub_1', notes: { uid: 'u1' }, ...extra } } } });

  assert.equal(await applySubscriptionEvent(db, ev('subscription.authenticated', { status: 'authenticated' })), true);
  assert.equal(db.store.get('users/u1').billing.status, 'trialing');

  const end = Math.floor((NOW + 30 * DAY) / 1000);
  await applySubscriptionEvent(db, ev('subscription.charged', { status: 'active', current_end: end }));
  let u = db.store.get('users/u1');
  assert.equal(u.billing.status, 'active');
  assert.equal(u.status, 'Active');
  assert.equal(u.subscriptionExpiry, new Date(end * 1000).toISOString());

  // A late "authenticated" does not undo the payment.
  assert.equal(await applySubscriptionEvent(db, ev('subscription.authenticated')), false);
  assert.equal(db.store.get('users/u1').billing.status, 'active');

  await applySubscriptionEvent(db, ev('subscription.halted', { status: 'halted' }));
  u = db.store.get('users/u1');
  assert.equal(u.billing.status, 'halted');
  assert.equal(u.status, 'Expired');
});

test('webhooks for an old subscription or unknown user are ignored', async () => {
  const db = fakeDb({ 'users/u1': { billing: { status: 'trialing', subscriptionId: 'sub_new' } } });
  const old = { event: 'subscription.cancelled', payload: { subscription: { entity: { id: 'sub_old', notes: { uid: 'u1' } } } } };
  assert.equal(await applySubscriptionEvent(db, old), false);
  assert.equal(await applySubscriptionEvent(db, { ...old, payload: { subscription: { entity: { id: 'x', notes: { uid: 'ghost' } } } } }), false);
  assert.equal(await applySubscriptionEvent(db, { event: 'payment.captured', payload: {} }), false);
  assert.equal(db.store.get('users/u1').billing.status, 'trialing');
  assert.equal(billingPatchFor('subscription.unknown', { id: 'x' }), null);
});

test('signature helper rejects missing parts', () => {
  assert.equal(verifySubscriptionSignature({ paymentId: 'p', subscriptionId: 's', signature: sign('p', 's'), secret: SECRET }), true);
  assert.equal(verifySubscriptionSignature({ paymentId: 'p', subscriptionId: 's', signature: sign('p', 's'), secret: '' }), false);
  assert.equal(verifySubscriptionSignature({ paymentId: 'p', subscriptionId: 's', signature: 'short', secret: SECRET }), false);
});

test('subscribe replaces the old billing and remembers earlier subscriptions', async () => {
  const db = fakeDb({
    'users/u1': { billingModel: 'trial', createdAt: NOW - 9 * DAY, billing: { status: 'cancelled', subscriptionId: 'sub_old', cancelAtPeriodEnd: true, scheduledChange: { planId: 'x' } } },
    'subscriptionPlans/starter': plan,
  });
  await withServer({ db, razorpay: fakeRazorpay() }, async (post) => {
    assert.equal((await post('/subscribe', { planId: 'starter' })).status, 200);
    const b = db.store.get('users/u1').billing;
    assert.equal(b.subscriptionId, 'sub_1');
    assert.deepEqual(b.previousSubscriptionIds, ['sub_old']);
    assert.equal(b.cancelAtPeriodEnd, undefined);
    assert.equal(b.scheduledChange, undefined);
    assert.equal(b.razorpayPlanId, 'plan_1');
  });
});

test('past-due subscriptions cannot start a second autopay', async () => {
  const db = fakeDb({ 'users/u1': { billing: { status: 'past_due', subscriptionId: 'sub_1' } }, 'subscriptionPlans/starter': plan });
  await withServer({ db, razorpay: fakeRazorpay() }, async (post) => {
    assert.equal((await post('/subscribe', { planId: 'starter' })).status, 409);
  });
});

test('change plan: upgrade now, downgrade at renewal, then a webhook applies it', async () => {
  const end = NOW + 20 * DAY;
  const active = { status: 'active', subscriptionId: 'sub_1', planId: 'starter', planName: 'Starter', amount: 499, cycle: 'monthly', currentPeriodEnd: end };
  const db = fakeDb({
    'users/up': { billing: { ...active } },
    'users/down': { billing: { ...active, planId: 'pro', planName: 'Pro', amount: 999 }, status: 'Suspended' },
    'users/trial': { billing: { ...active, status: 'trialing' } },
    'subscriptionPlans/starter': plan,
    'subscriptionPlans/pro': { name: 'Pro', monthlyPrice: 999, annualPrice: 9990, status: 'Active' },
  });
  const razorpay = fakeRazorpay();
  await withServer({ db, razorpay }, async (post) => {
    const up = await post('/change-plan', { planId: 'pro' }, 'up');
    assert.equal(up.status, 200);
    assert.equal(up.body.when, 'now');
    assert.equal(razorpay.calls.updates[0].schedule_change_at, 'now');
    let u = db.store.get('users/up');
    assert.equal(u.billing.planName, 'Pro');
    assert.equal(u.billing.amount, 999);
    assert.equal(u.planName, 'Pro');

    // Same plan again is refused; Starter yearly (₹415/month) is a downgrade from Pro monthly.
    assert.equal((await post('/change-plan', { planId: 'pro' }, 'up')).status, 400);
    const down = await post('/change-plan', { planId: 'starter', cycle: 'yearly' }, 'down');
    assert.equal(down.body.when, 'cycle_end');
    assert.equal(down.body.effectiveAt, end);
    u = db.store.get('users/down');
    assert.equal(u.billing.planName, 'Pro');
    assert.equal(u.billing.scheduledChange.planName, 'Starter');
    assert.equal(u.billing.scheduledChange.cycle, 'yearly');
    assert.equal(razorpay.calls.updates[1].remaining_count, 10);

    // Renewal on the new plan: Razorpay sends subscription.updated / charged.
    const rzPlanId = u.billing.scheduledChange.razorpayPlanId;
    await applySubscriptionEvent(db, { event: 'subscription.updated', payload: { subscription: { entity: { id: 'sub_1', status: 'active', plan_id: rzPlanId, notes: { uid: 'down' } } } } });
    u = db.store.get('users/down');
    assert.equal(u.billing.planName, 'Starter');
    assert.equal(u.billing.cycle, 'yearly');
    assert.equal(u.billing.scheduledChange, null);
    assert.equal(u.status, 'Suspended', 'a payment never lifts an admin suspension');

    assert.equal((await post('/change-plan', { planId: 'pro' }, 'trial')).status, 400);
  });
});

test('a scheduled change can be withdrawn', async () => {
  const db = fakeDb({
    'users/u1': { billing: { status: 'active', subscriptionId: 'sub_1', scheduledChange: { planId: 'starter' } } },
    'users/u2': { billing: { status: 'active', subscriptionId: 'sub_2' } },
  });
  const razorpay = fakeRazorpay();
  await withServer({ db, razorpay }, async (post) => {
    assert.equal((await post('/cancel-change', {}, 'u1')).status, 200);
    assert.equal(db.store.get('users/u1').billing.scheduledChange, null);
    assert.deepEqual(razorpay.calls.unschedules, ['sub_1']);
    assert.equal((await post('/cancel-change', {}, 'u2')).status, 400);
  });
});

test('invoice history covers current and earlier subscriptions, newest first', async () => {
  const db = fakeDb({ 'users/u1': { billing: { status: 'active', subscriptionId: 'sub_new', previousSubscriptionIds: ['sub_old', 'sub_broken'] } } });
  const razorpay = fakeRazorpay();
  await withServer({ db, razorpay }, async (post) => {
    const res = await post('/invoices', null, 'u1', 'GET');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.invoices.map((i) => i.id), ['inv_sub_new', 'inv_sub_old']);
    assert.equal(res.body.invoices[0].amount, 499);
    assert.equal(res.body.invoices[0].url, 'https://rzp.io/i/x');
    assert.equal((await post('/invoices', null, null, 'GET')).status, 401);
  });
});

test('a cancelled subscription stays cancelled when late webhooks arrive', async () => {
  const db = fakeDb({ 'users/u1': { billing: { status: 'cancelled', subscriptionId: 'sub_1', cancelAtPeriodEnd: true } } });
  const ev = (event) => ({ event, payload: { subscription: { entity: { id: 'sub_1', status: 'active', notes: { uid: 'u1' } } } } });
  assert.equal(await applySubscriptionEvent(db, ev('subscription.charged')), false);
  assert.equal(db.store.get('users/u1').billing.status, 'cancelled');
});

test('cancel at period end is cleared once Razorpay closes the subscription', async () => {
  const db = fakeDb({ 'users/u1': { billing: { status: 'active', subscriptionId: 'sub_1', cancelAtPeriodEnd: true } } });
  await applySubscriptionEvent(db, { event: 'subscription.cancelled', payload: { subscription: { entity: { id: 'sub_1', status: 'cancelled', notes: { uid: 'u1' } } } } });
  const u = db.store.get('users/u1');
  assert.equal(u.billing.status, 'cancelled');
  assert.equal(u.billing.cancelAtPeriodEnd, false);
  assert.equal(u.status, 'Expired');
});

test('failed renewal marks the account past due', async () => {
  const db = fakeDb({ 'users/u1': { billing: { status: 'active', subscriptionId: 'sub_1' } } });
  await applySubscriptionEvent(db, { event: 'subscription.pending', payload: { subscription: { entity: { id: 'sub_1', status: 'pending', notes: { uid: 'u1' } } } } });
  assert.equal(db.store.get('users/u1').billing.status, 'past_due');
  assert.equal(db.store.get('users/u1').status, 'Past Due');
});
