import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import axios from "axios";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Check, CreditCard, ExternalLink, FileText, Loader2, X } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useSubscription } from "../../context/SubscriptionContext";
import { useSubscriptionPlans } from "../../hooks/useSuperAdminFirestore";
import { backendUrl } from "../../lib/backend";
import { loadRazorpayScript } from "../../utils/loadRazorpay";
import { SETUP_FEE_RUPEES, TRIAL_DAYS } from "../../utils/subscriptionAccess";
import { AVAILABLE_FEATURES, planHasFeature } from "../../utils/planFeatures";
import TopBar from "../../components/ui/TopBar";

// Subscription & billing for the business owner, laid out like Zoho Billing's
// customer portal: subscription overview, plan picker (subscribe / upgrade /
// downgrade), and the invoices Razorpay raised. Server: Backend/billing/subscription.js.

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const priceOf = (plan, cycle) => Number(cycle === "yearly" ? plan.annualPrice : plan.monthlyPrice || plan.price) || 0;
const perMonth = (amount, cycle) => (cycle === "yearly" ? Number(amount || 0) / 12 : Number(amount || 0));
const per = (cycle) => (cycle === "yearly" ? "year" : "month");
const apiError = (err, fallback) => err.response?.data?.error || err.message || fallback;

const HEADINGS = {
  setup: ["Start your free trial", `Set up autopay to use Bill AI free for ${TRIAL_DAYS} days.`],
  expired: ["Your subscription has ended", "Choose a plan to keep using your books. Your data is safe."],
  suspended: ["Account suspended", "This account was suspended by the platform team. Contact support to restore it."],
};
const LOCK_REASONS = {
  halted: "Autopay could not collect your payment after several tries. Subscribe again to continue.",
  past_due: "Your renewal payment failed and the grace period is over. Subscribe again to continue.",
  cancelled: "Your subscription was cancelled.",
};
const STATUS_PILLS = {
  live: ["Live", "bg-emerald-50 text-emerald-700 ring-emerald-200"],
  nonRenewing: ["Non-renewing", "bg-amber-50 text-amber-700 ring-amber-200"],
  trialing: ["Trial", "bg-blue-50 text-blue-700 ring-blue-200"],
  past_due: ["Unpaid", "bg-red-50 text-red-700 ring-red-200"],
  halted: ["Halted", "bg-red-50 text-red-700 ring-red-200"],
  cancelled: ["Cancelled", "bg-gray-100 text-gray-600 ring-gray-200"],
};
const INVOICE_PILLS = {
  paid: "bg-emerald-50 text-emerald-700",
  issued: "bg-amber-50 text-amber-700",
  partially_paid: "bg-amber-50 text-amber-700",
  expired: "bg-gray-100 text-gray-600",
  cancelled: "bg-gray-100 text-gray-600",
};
const LIMIT_LABELS = [
  ["users", "users"],
  ["branches", "branches"],
  ["products", "products"],
  ["invoices", "invoices / month"],
];
const limitText = (v) => (Number(v) <= 0 || Number(v) >= 99999 ? "Unlimited" : Number(v).toLocaleString("en-IN"));

function Pill({ kind }) {
  const [label, cls] = STATUS_PILLS[kind] || [kind, "bg-gray-100 text-gray-600 ring-gray-200"];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}>{label}</span>;
}
Pill.propTypes = { kind: PropTypes.string.isRequired };

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-gray-900">{children}</dd>
    </div>
  );
}
Detail.propTypes = { label: PropTypes.string.isRequired, children: PropTypes.node };

function ConfirmDialog({ title, body, confirmLabel, danger, busy, onConfirm, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
        <div className="mt-2 text-sm text-gray-600">{body}</div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            Keep as is
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${danger ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"}`}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
ConfirmDialog.propTypes = {
  title: PropTypes.string.isRequired,
  body: PropTypes.node,
  confirmLabel: PropTypes.string.isRequired,
  danger: PropTypes.bool,
  busy: PropTypes.bool,
  onConfirm: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default function BillingPage({ locked = false }) {
  const { user, signOut } = useContext(AuthContext);
  const { success, error: toastError } = useToast();
  const { profile, access } = useSubscription();
  const { plans, loading: plansLoading } = useSubscriptionPlans();
  const billing = profile?.billing || access.billing || {};
  const [cycle, setCycle] = useState(billing.cycle === "yearly" ? "yearly" : "monthly");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState(null); // { kind: "cancel" | "change", plan? }
  const [showPlans, setShowPlans] = useState(false);
  const [invoices, setInvoices] = useState(null);

  const status = billing.status || "";
  const subscribed = ["active", "trialing", "past_due"].includes(status);
  const canSubscribe = access.state !== "suspended" && !subscribed;
  const canChange = status === "active" && !billing.cancelAtPeriodEnd;
  const pickerOpen = canSubscribe || (canChange && showPlans);
  const inTrialWindow = profile?.billingModel === "trial" && access.trialEndsAt && Date.now() < access.trialEndsAt;

  let pill = status;
  if (status === "active") pill = billing.cancelAtPeriodEnd ? "nonRenewing" : "live";
  let nextBilling = null;
  if (status === "active" && !billing.cancelAtPeriodEnd) nextBilling = billing.nextChargeAt || billing.currentPeriodEnd;
  if (status === "trialing" && !access.cancelled) nextBilling = billing.firstChargeAt || access.trialEndsAt;

  const available = useMemo(
    () => plans.filter((p) => (p.status || "Active") === "Active" && priceOf(p, cycle) > 0).sort((a, b) => priceOf(a, cycle) - priceOf(b, cycle)),
    [plans, cycle]
  );
  const yearlySaving = useMemo(() => {
    const savings = plans
      .filter((p) => priceOf(p, "monthly") > 0 && priceOf(p, "yearly") > 0)
      .map((p) => 1 - priceOf(p, "yearly") / (priceOf(p, "monthly") * 12));
    return savings.length ? Math.round(Math.max(...savings) * 100) : 0;
  }, [plans]);

  const loadInvoices = useCallback(async () => {
    if (!billing.subscriptionId) return setInvoices([]);
    try {
      const { data } = await axios.get(backendUrl("/api/billing/invoices"));
      setInvoices(data.invoices || []);
    } catch {
      setInvoices([]);
    }
  }, [billing.subscriptionId]);
  useEffect(() => {
    loadInvoices();
  }, [loadInvoices, status, billing.currentPeriodEnd]);

  const subscribe = async (plan) => {
    setBusy(plan.id);
    try {
      if (!(await loadRazorpayScript())) throw new Error("Razorpay could not load. Check your internet connection.");
      const { data } = await axios.post(backendUrl("/api/billing/subscribe"), { planId: plan.id, cycle });
      const checkout = new window.Razorpay({
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: "Bill AI",
        description: data.setupFee
          ? `${data.planName}: ${inr(data.setupFee)} now, ${inr(data.amount)} from ${fmtDate(data.firstChargeAt)}`
          : `${data.planName}: ${inr(data.amount)}/${per(data.cycle)}`,
        prefill: { email: user?.email || "", name: user?.displayName || "" },
        theme: { color: "#2563eb" },
        handler: async (response) => {
          try {
            await axios.post(backendUrl("/api/billing/verify"), response);
            success(data.setupFee ? "Autopay is set up. Enjoy your free trial!" : "Subscription active. Thank you!");
          } catch (err) {
            toastError(apiError(err, "We could not confirm the payment. It will update automatically in a few minutes."));
          } finally {
            setBusy("");
          }
        },
        modal: { ondismiss: () => setBusy("") },
      });
      checkout.on("payment.failed", (resp) => {
        toastError(resp.error?.description || "Payment failed. Please try again.");
        setBusy("");
      });
      checkout.open();
    } catch (err) {
      toastError(apiError(err, "Could not start checkout."));
      setBusy("");
    }
  };

  const run = async (key, request, done) => {
    setBusy(key);
    try {
      const { data } = await request();
      done(data);
      setConfirm(null);
    } catch (err) {
      toastError(apiError(err, "Something went wrong. Please try again."));
    } finally {
      setBusy("");
    }
  };

  const cancelSubscription = () => run("cancel", () => axios.post(backendUrl("/api/billing/cancel")), (data) => {
    success(data.cancelAtPeriodEnd ? `Cancelled. You keep access until ${fmtDate(billing.currentPeriodEnd)}.` : "Autopay cancelled.");
  });
  const changePlan = (plan) => run("change", () => axios.post(backendUrl("/api/billing/change-plan"), { planId: plan.id, cycle }), (data) => {
    success(data.when === "now" ? `You are now on ${data.planName}.` : `${data.planName} starts on ${fmtDate(data.effectiveAt)}.`);
    setShowPlans(false);
  });
  const cancelChange = () => run("cancel-change", () => axios.post(backendUrl("/api/billing/cancel-change")), () => success("Scheduled plan change withdrawn."));

  const isCurrent = (plan) => status === "active" && plan.id === billing.planId && cycle === (billing.cycle || "monthly");
  const isUpgrade = (plan) => perMonth(priceOf(plan, cycle), cycle) > perMonth(billing.amount, billing.cycle);

  const planAction = (plan) => {
    if (canChange) {
      if (isCurrent(plan)) return <button type="button" disabled className="w-full rounded-xl border border-gray-200 py-2.5 text-sm font-semibold text-gray-500">Current plan</button>;
      const up = isUpgrade(plan);
      return (
        <button type="button" onClick={() => setConfirm({ kind: "change", plan })} disabled={!!busy}
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60 ${up ? "bg-blue-600 text-white hover:bg-blue-700" : "border border-gray-300 text-gray-700 hover:bg-gray-50"}`}>
          {up ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
          {up ? "Upgrade" : "Downgrade"}
        </button>
      );
    }
    return (
      <>
        <button type="button" onClick={() => subscribe(plan)} disabled={!!busy}
          className={`w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-60 ${plan.popular ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-gray-900 text-white hover:bg-gray-800"}`}>
          {busy === plan.id ? "Opening checkout…" : inTrialWindow ? `Start free trial · pay ${inr(SETUP_FEE_RUPEES)}` : "Subscribe"}
        </button>
        {inTrialWindow && (
          <p className="mt-2 text-xs text-gray-500">
            {inr(SETUP_FEE_RUPEES)} today sets up UPI / card autopay. {inr(priceOf(plan, cycle))} is charged automatically on {fmtDate(access.trialEndsAt)} unless you cancel before then.
          </p>
        )}
      </>
    );
  };

  const [title, subtitle] = HEADINGS[access.state] || ["Subscription & Billing", "Your plan, autopay and billing history."];

  const body = (
    <div className="w-full space-y-6">
      <TopBar
        title={title}
        subtitle={<>{subtitle}{access.state === "expired" && LOCK_REASONS[access.reason] && <span className="mt-2 block text-red-600">{LOCK_REASONS[access.reason]}</span>}</>}
      />

      {/* Subscription overview */}
      {billing.subscriptionId && status && status !== "pending" && (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-5">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-gray-900">{billing.planName || "Your plan"}</h2>
                <Pill kind={pill} />
              </div>
              <p className="mt-1 text-sm text-gray-500">{inr(billing.amount)} / {per(billing.cycle)} · billed {billing.cycle === "yearly" ? "yearly" : "monthly"} through Razorpay autopay</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canChange && (
                <button type="button" onClick={() => setShowPlans((v) => !v)} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                  {showPlans ? "Hide plans" : "Change plan"}
                </button>
              )}
              {subscribed && !billing.cancelAtPeriodEnd && !access.cancelled && (
                <button type="button" onClick={() => setConfirm({ kind: "cancel" })} disabled={!!busy} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60">
                  Cancel subscription
                </button>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-5 p-5 md:grid-cols-3 lg:grid-cols-5">
            <Detail label="Subscription ID"><span className="font-mono text-xs">{billing.subscriptionId}</span></Detail>
            <Detail label={status === "trialing" ? "Trial ends" : "Current period ends"}>
              {fmtDate(status === "trialing" ? access.trialEndsAt : billing.currentPeriodEnd)}
            </Detail>
            <Detail label="Next billing date">{nextBilling ? fmtDate(nextBilling) : "—"}</Detail>
            <Detail label="Next charge">{nextBilling ? inr(billing.scheduledChange?.amount ?? billing.amount) : "—"}</Detail>
            <Detail label="Payment method">
              <span className="inline-flex items-center gap-1.5"><CreditCard className="h-4 w-4 text-gray-400" />Razorpay autopay</span>
            </Detail>
          </dl>

          {billing.scheduledChange && (
            <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              <span>
                Changes to <strong>{billing.scheduledChange.planName}</strong> ({inr(billing.scheduledChange.amount)}/{per(billing.scheduledChange.cycle)}) on {fmtDate(billing.scheduledChange.at || billing.currentPeriodEnd)}.
              </span>
              <button type="button" onClick={cancelChange} disabled={!!busy} className="font-semibold underline disabled:opacity-60">
                {busy === "cancel-change" ? "Withdrawing…" : "Keep current plan"}
              </button>
            </div>
          )}
          {billing.cancelAtPeriodEnd && status === "active" && (
            <div className="mx-5 mb-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Cancelled: no more charges. You keep access until {fmtDate(billing.currentPeriodEnd)}; subscribe again after that to continue.
            </div>
          )}
          {status === "past_due" && (
            <div className="mx-5 mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              The renewal payment failed. Razorpay retries automatically; keep funds in your UPI / card account. Access continues until {fmtDate(access.graceEndsAt)}.
            </div>
          )}
          {status === "trialing" && (
            <div className="mx-5 mb-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-gray-700">
              {access.cancelled
                ? `Autopay cancelled. Your trial ends on ${fmtDate(access.trialEndsAt)}.`
                : `Free trial until ${fmtDate(access.trialEndsAt)}. The first autopay charge of ${inr(billing.amount)} is on that day. Plan changes open after the first payment.`}
            </div>
          )}
        </section>
      )}

      {/* Plans */}
      {pickerOpen && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-gray-900">{canChange ? "Change plan" : "Choose a plan"}</h2>
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 text-sm">
              {["monthly", "yearly"].map((c) => (
                <button key={c} type="button" onClick={() => setCycle(c)}
                  className={`rounded-lg px-4 py-1.5 font-semibold capitalize ${cycle === c ? "bg-blue-600 text-white" : "text-gray-600"}`}>
                  {c}
                  {c === "yearly" && yearlySaving > 0 && <span className={`ml-1.5 text-xs ${cycle === c ? "text-blue-100" : "text-emerald-600"}`}>save {yearlySaving}%</span>}
                </button>
              ))}
            </div>
          </div>
          {canChange && (
            <p className="mb-4 text-sm text-gray-500">Upgrades start right away. Downgrades start at your next renewal on {fmtDate(billing.currentPeriodEnd)}, so you keep what you paid for until then.</p>
          )}

          {plansLoading && <p className="text-sm text-gray-500">Loading plans…</p>}
          {!plansLoading && available.length === 0 && (
            <p className="text-sm text-gray-500">No {cycle} plans are available right now. Please contact support.</p>
          )}

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {available.map((plan) => {
              const price = priceOf(plan, cycle);
              return (
                <div key={plan.id} className={`relative flex flex-col rounded-2xl bg-white p-6 ${plan.popular ? "border-2 border-blue-600 shadow-lg" : "border border-slate-200"} ${isCurrent(plan) ? "ring-2 ring-emerald-400" : ""}`}>
                  {plan.popular && <span className="absolute -top-3 left-6 rounded-full bg-blue-600 px-3 py-0.5 text-xs font-bold text-white">Most popular</span>}
                  <h3 className="text-lg font-bold text-gray-900">{plan.name}</h3>
                  {plan.description && <p className="mt-1 text-sm text-gray-500">{plan.description}</p>}
                  <p className="mt-4 text-3xl font-black text-gray-900">
                    {inr(price)}<span className="text-sm font-medium text-gray-500">/{per(cycle)}</span>
                  </p>
                  <p className="mt-1 h-4 text-xs text-gray-500">{cycle === "yearly" ? `${inr(Math.round(price / 12))}/month, billed yearly` : ""}</p>

                  <ul className="mt-5 space-y-2 text-sm">
                    {plan.limits && LIMIT_LABELS.filter(([k]) => plan.limits[k] != null).map(([k, label]) => (
                      <li key={k} className="flex items-center gap-2 text-gray-700"><Check className="h-4 w-4 text-emerald-600" />{limitText(plan.limits[k])} {label}</li>
                    ))}
                    {AVAILABLE_FEATURES.map((f) => {
                      const has = planHasFeature(plan, f);
                      return (
                        <li key={f.id} className={`flex items-center gap-2 ${has ? "text-gray-700" : "text-gray-400 line-through"}`}>
                          {has ? <Check className="h-4 w-4 text-emerald-600" /> : <X className="h-4 w-4 text-gray-300" />}{f.name}
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mt-auto pt-6">{planAction(plan)}</div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Billing history */}
      {billing.subscriptionId && (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
            <FileText className="h-5 w-5 text-gray-400" />
            <h2 className="text-base font-bold text-gray-900">Billing history</h2>
          </div>
          {invoices === null ? (
            <p className="px-5 py-6 text-sm text-gray-500">Loading invoices…</p>
          ) : invoices.length === 0 ? (
            <p className="px-5 py-6 text-sm text-gray-500">No invoices yet. Razorpay raises one for every autopay charge.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Invoice #</th>
                    <th className="px-5 py-3">Billing period</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-5 py-3 text-gray-700">{fmtDate(inv.date)}</td>
                      <td className="px-5 py-3 font-mono text-xs text-gray-700">{inv.number}</td>
                      <td className="px-5 py-3 text-gray-500">{inv.periodStart ? `${fmtDate(inv.periodStart)} – ${fmtDate(inv.periodEnd)}` : inv.description || "—"}</td>
                      <td className="px-5 py-3 text-right font-semibold text-gray-900">{inr(inv.amount)}</td>
                      <td className="px-5 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${INVOICE_PILLS[inv.status] || "bg-gray-100 text-gray-600"}`}>{inv.status.replace("_", " ")}</span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {inv.url && (
                          <a href={inv.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline">
                            View <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {confirm?.kind === "cancel" && (
        <ConfirmDialog
          title="Cancel subscription?"
          danger
          busy={busy === "cancel"}
          confirmLabel="Cancel subscription"
          body={status === "active"
            ? `Autopay stops now. You keep using ${billing.planName || "your plan"} until ${fmtDate(billing.currentPeriodEnd)}, then the account locks until you subscribe again.`
            : "Autopay stops now and nothing more is charged. The account locks when the trial ends."}
          onConfirm={cancelSubscription}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "change" && (
        <ConfirmDialog
          title={`${isUpgrade(confirm.plan) ? "Upgrade" : "Downgrade"} to ${confirm.plan.name}?`}
          busy={busy === "change"}
          confirmLabel={`Confirm ${isUpgrade(confirm.plan) ? "upgrade" : "downgrade"}`}
          body={isUpgrade(confirm.plan)
            ? `${confirm.plan.name} (${inr(priceOf(confirm.plan, cycle))}/${per(cycle)}) starts now and autopay charges the new price from here on.`
            : `You stay on ${billing.planName} until ${fmtDate(billing.currentPeriodEnd)}. From then autopay charges ${inr(priceOf(confirm.plan, cycle))}/${per(cycle)} for ${confirm.plan.name}.`}
          onConfirm={() => changePlan(confirm.plan)}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  );

  if (!locked) return body;
  return (
    <div className="min-h-screen bg-slate-100 px-6 py-10">
      <div className="mb-6 flex items-center justify-between text-sm text-gray-500">
        <span className="font-bold text-gray-900">Bill AI</span>
        <button type="button" onClick={signOut} className="hover:text-blue-600">Sign out</button>
      </div>
      {body}
    </div>
  );
}

BillingPage.propTypes = {
  locked: PropTypes.bool,
};
