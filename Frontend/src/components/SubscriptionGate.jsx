import React, { useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Link, useLocation } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase/config";
import { AuthContext } from "../context/AuthContext";
import { SubscriptionContext, useSubscription } from "../context/SubscriptionContext";
import { Lock } from "lucide-react";
import { getAccess } from "../utils/subscriptionAccess";
import { entitlementsFor, FEATURE_ROUTES, featureName } from "../utils/planLimits";
import BillingPage from "../pages/billing/BillingPage";

// Free trial + autopay. Watches the business profile live (Razorpay webhooks
// update it) and either lets the app through, adds a trial banner, or swaps
// the app for the billing page. firestore.rules enforces the same on writes.

const fmtDate = (ms) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function TrialBanner({ access }) {
  const b = access.billing;
  let text;
  if (access.state === "past_due") text = `Your last autopay payment failed. Razorpay will retry it; if it still fails, the account locks on ${fmtDate(access.graceEndsAt)}.`;
  else if (access.state === "active") text = `Your ${b.planName ? `${b.planName} ` : ""}subscription is cancelled and ends on ${fmtDate(b.currentPeriodEnd)}.`;
  else if (access.cancelled) text = `Autopay cancelled. Your trial ends on ${fmtDate(access.trialEndsAt)} and the account will then be locked.`;
  else if (access.chargePending) text = "Your free trial has ended. We are collecting the first payment through autopay.";
  else {
    const left = access.daysLeft === 1 ? "1 day" : `${access.daysLeft} days`;
    const amount = b.amount ? `₹${Number(b.amount).toLocaleString("en-IN")}/${b.cycle === "yearly" ? "year" : "month"}` : "Your plan";
    text = `Free trial: ${left} left. ${amount} will be charged automatically on ${fmtDate(access.trialEndsAt)}.`;
  }
  return (
    <div className="ml-64 flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-6 py-2 text-sm text-amber-900">
      <span>{text}</span>
      <Link to="/billing" className="font-semibold underline">Manage billing</Link>
    </div>
  );
}

TrialBanner.propTypes = { access: PropTypes.object.isRequired };

export default function SubscriptionGate({ children }) {
  const { user, switchWorkspace } = useContext(AuthContext);
  const businessUid = user?.businessUid || user?.uid;
  const [profile, setProfile] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!businessUid) return undefined;
    setLoaded(false);
    const unsub = onSnapshot(
      doc(db, "users", businessUid),
      (snap) => {
        setProfile(snap.exists() ? snap.data() : null);
        setLoaded(true);
      },
      () => setLoaded(true) // offline: do not lock anyone out; the rules still apply
    );
    // Lock on time when the trial runs out while the app is open.
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [businessUid]);

  // The chosen plan, live, for its features and limits.
  const planId = profile?.billing?.planId || "";
  const [plan, setPlan] = useState(null);
  useEffect(() => {
    if (!planId) return setPlan(null);
    return onSnapshot(doc(db, "subscriptionPlans", String(planId)), (snap) => setPlan(snap.exists() ? snap.data() : null), () => setPlan(null));
  }, [planId]);

  const access = getAccess(profile, now);
  const entitlements = React.useMemo(() => entitlementsFor(profile, plan), [profile, plan]);
  const value = React.useMemo(() => ({ profile, access, plan, entitlements }), [profile, plan, entitlements, access.state, access.daysLeft, access.billing]); // eslint-disable-line react-hooks/exhaustive-deps

  let content = children;
  if (loaded && !access.allowed) {
    content = user?.role === "owner" ? (
      <BillingPage locked />
    ) : (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <h1 className="text-xl font-bold text-gray-900 mb-2">This workspace is locked</h1>
          <p className="text-sm text-gray-600">
            The subscription for {user?.businessName || "this business"} is not active. Ask the business owner to set up billing.
          </p>
          <button type="button" onClick={() => switchWorkspace(null)} className="mt-5 rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            Go to my own account
          </button>
        </div>
      </div>
    );
  } else if (loaded && (["trial", "past_due"].includes(access.state) || (access.state === "active" && access.billing.cancelAtPeriodEnd && access.billing.currentPeriodEnd))) {
    content = (
      <>
        <TrialBanner access={access} />
        {children}
      </>
    );
  }

  return <SubscriptionContext.Provider value={value}>{content}</SubscriptionContext.Provider>;
}

SubscriptionGate.propTypes = {
  children: PropTypes.node.isRequired,
};

// A page that needs a plan feature (utils/planLimits.js FEATURE_ROUTES).
export function FeatureGate({ children }) {
  const { entitlements } = useSubscription();
  const { pathname } = useLocation();
  const feature = FEATURE_ROUTES[pathname];
  if (!feature || !entitlements || entitlements.has(feature)) return children;
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mb-2 text-xl font-bold text-gray-900">{featureName(feature)} is not in your plan</h1>
        <p className="text-sm text-gray-600">
          Your {entitlements.planName || "current"} plan does not include {featureName(feature)}. Upgrade to a plan that has it to open this page.
        </p>
        <Link to="/billing" className="mt-5 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
          See plans
        </Link>
      </div>
    </div>
  );
}

FeatureGate.propTypes = {
  children: PropTypes.node.isRequired,
};
