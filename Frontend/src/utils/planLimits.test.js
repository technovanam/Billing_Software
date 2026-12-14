import { test } from "node:test";
import assert from "node:assert/strict";
import { entitlementsFor, limitViolation, LIMITED_COLLECTIONS } from "./planLimits.js";

const plan = {
  name: "Starter",
  limits: { users: 2, branches: 3, products: 100, invoices: 0 },
  features: { billing: true, reports: false, inventory: true },
};
const sub = (status = "active") => ({ billing: { planId: "starter", status } });

test("accounts without a running plan are not limited", () => {
  for (const ent of [entitlementsFor(null, plan), entitlementsFor({}, plan), entitlementsFor(sub("cancelled"), plan), entitlementsFor(sub(), null)]) {
    assert.equal(ent.gated, false);
    assert.equal(ent.has("reports"), true);
    assert.equal(ent.limit("products"), Infinity);
  }
});

test("features follow the plan, during the trial too", () => {
  for (const status of ["active", "trialing", "past_due"]) {
    const ent = entitlementsFor(sub(status), plan);
    assert.equal(ent.has("reports"), false);
    assert.equal(ent.has("inventory"), true);
  }
  // Plans saved with a feature list instead of switches.
  assert.equal(entitlementsFor(sub(), { features: ["Advanced Reports"] }).has("reports"), true);
});

test("limits count the owner and the main location; 0 means unlimited", () => {
  const ent = entitlementsFor(sub(), plan);
  assert.equal(limitViolation(ent, "products", 99), null);
  assert.match(limitViolation(ent, "products", 100), /Starter plan allows 100 products/);
  assert.equal(limitViolation(ent, "users", 0), null); // owner + 1 member = 2
  assert.match(limitViolation(ent, "users", 1), /allows 2 users/);
  assert.equal(limitViolation(ent, "invoices", 5000), null);
  // No multi-outlet feature: only the main location.
  assert.match(limitViolation(ent, "branches", 0), /allows 1 locations/);
  const multi = entitlementsFor(sub(), { ...plan, features: { multiBranch: true } });
  assert.equal(limitViolation(multi, "branches", 1), null);
  assert.match(limitViolation(multi, "branches", 2), /allows 3 locations/);
});

test("limited collections", () => {
  assert.deepEqual(LIMITED_COLLECTIONS, { products: "products", invoices: "invoices", godowns: "branches", team: "users" });
});
