import { test } from "node:test";
import assert from "node:assert/strict";
import { getAccess } from "./subscriptionAccess.js";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 9, 8);
const trial = (billing, extra = {}) => ({ billingModel: "trial", createdAt: { toMillis: () => T0 }, billing, ...extra });

test("accounts from before trials are not gated", () => {
  assert.deepEqual(getAccess({ companyName: "Old" }, T0), { state: "legacy", allowed: true });
  assert.equal(getAccess(null, T0).allowed, true);
});

test("new account must set up autopay before using the trial", () => {
  const a = getAccess(trial(undefined), T0 + DAY);
  assert.equal(a.state, "setup");
  assert.equal(a.allowed, false);
  assert.equal(a.daysLeft, 2);
});

test("autopay set up: usable for 3 days, then a day of grace for the first charge", () => {
  const p = trial({ status: "trialing" });
  assert.equal(getAccess(p, T0 + 2.5 * DAY).state, "trial");
  assert.equal(getAccess(p, T0 + 2.5 * DAY).daysLeft, 1);
  const pending = getAccess(p, T0 + 3.5 * DAY);
  assert.equal(pending.allowed, true);
  assert.equal(pending.chargePending, true);
  assert.equal(getAccess(p, T0 + 4 * DAY + 1).state, "expired");
});

test("no autopay after 3 days: locked", () => {
  assert.equal(getAccess(trial({ status: "pending" }), T0 + 3 * DAY).state, "expired");
});

test("paid stays open; failed payment, cancel after trial and suspension lock", () => {
  assert.equal(getAccess(trial({ status: "active" }), T0 + 40 * DAY).state, "active");
  assert.equal(getAccess(trial({ status: "halted" }), T0 + 40 * DAY).reason, "halted");
  assert.equal(getAccess(trial({ status: "cancelled" }), T0 + DAY).cancelled, true);
  assert.equal(getAccess(trial({ status: "cancelled" }), T0 + 3 * DAY).allowed, false);
  assert.equal(getAccess(trial({ status: "active" }, { status: "Suspended" }), T0).state, "suspended");
});

test("failed renewal: 7 days of grace after the paid period while Razorpay retries", () => {
  const p = trial({ status: "past_due", currentPeriodEnd: T0 + 33 * DAY });
  const during = getAccess(p, T0 + 35 * DAY);
  assert.equal(during.state, "past_due");
  assert.equal(during.allowed, true);
  assert.equal(during.graceEndsAt, T0 + 40 * DAY);
  const after = getAccess(p, T0 + 40 * DAY + 1);
  assert.equal(after.state, "expired");
  assert.equal(after.reason, "past_due");
  assert.equal(getAccess(trial({ status: "past_due" }), T0 + 40 * DAY).allowed, false);
});
