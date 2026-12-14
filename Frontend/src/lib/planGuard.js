// Checks the subscription plan's usage limits before a new product, invoice,
// location or team member is created (rules in utils/planLimits.js).
import { collection, doc, getCountFromServer, getDoc, query, Timestamp, where } from "firebase/firestore";
import { db } from "./firebase/config";
import { entitlementsFor, LIMIT_RULES, LIMITED_COLLECTIONS, limitViolation, startOfMonth } from "../utils/planLimits.js";

const cache = new Map();
async function entitlements(uid) {
  const hit = cache.get(uid);
  if (hit && Date.now() - hit.at < 30000) return hit.value;
  const profile = (await getDoc(doc(db, "users", uid))).data() || null;
  const planId = profile?.billing?.planId;
  const plan = planId ? (await getDoc(doc(db, "subscriptionPlans", String(planId)))).data() || null : null;
  const value = entitlementsFor(profile, plan);
  cache.set(uid, { at: Date.now(), value });
  return value;
}

// Throws with a readable message when one more would exceed the plan. A
// failed lookup (offline) never blocks work.
export async function guardPlanLimit(uid, collectionName) {
  const key = LIMITED_COLLECTIONS[collectionName];
  if (!key || !uid) return;
  let why = null;
  try {
    const ent = await entitlements(uid);
    if (ent.limit(key) === Infinity) return;
    const ref = collection(db, "users", uid, LIMIT_RULES[key].collection);
    const q = LIMIT_RULES[key].monthly ? query(ref, where("createdAt", ">=", Timestamp.fromDate(startOfMonth()))) : ref;
    const count = (await getCountFromServer(q)).data().count;
    why = limitViolation(ent, key, count);
  } catch (err) {
    console.warn("Plan limit check skipped:", err.message);
  }
  if (why) throw new Error(why);
}
