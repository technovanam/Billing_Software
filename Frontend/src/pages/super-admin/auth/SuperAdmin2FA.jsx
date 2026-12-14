import React, { useEffect, useState } from "react";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { useSuperAdminAuth } from "../../../context/SuperAdminAuthContext";
import { ShieldCheck, Smartphone, ArrowRight, Lock, AlertCircle, KeyRound } from "lucide-react";
import AuthCollage from "../../../components/AuthCollage";

// Step 2 of platform-admin sign-in: a code from an authenticator app
// (Google Authenticator, Microsoft Authenticator, 1Password, ...).
// The code is checked by the backend; nothing here can skip it.
export default function SuperAdmin2FA() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [enrollment, setEnrollment] = useState(null); // { secret, otpauthUrl }
  const [enrolling, setEnrolling] = useState(false);

  const { verify2FA, startEnrollment, pendingAdmin } = useSuperAdminAuth();
  const navigate = useNavigate();
  const needsSetup = pendingAdmin && !pendingAdmin.enrolled;

  useEffect(() => {
    if (!needsSetup || enrollment || enrolling) return;
    setEnrolling(true);
    startEnrollment()
      .then(setEnrollment)
      .catch((err) => setError(err.message || "Could not start two-factor setup."))
      .finally(() => setEnrolling(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsSetup]);

  // Reached without a password step (page refresh, direct link): start over.
  if (!pendingAdmin) return <Navigate to="/signin" replace />;

  const handleVerify = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!/^\d{6}$/.test(code.replace(/\s/g, ""))) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await verify2FA(code);
      navigate("/super-admin/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Invalid authentication code. Please try again.");
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const groupedSecret = enrollment?.secret ? enrollment.secret.match(/.{1,4}/g).join(" ") : "";

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white">
      <AuthCollage />

      <div className="w-full lg:w-[45%] min-h-screen flex flex-col justify-between px-6 sm:px-10 lg:px-12 py-6 flex-shrink-0 bg-white">
        <div className="flex items-center justify-between pb-4">
          <Link to="/signin" className="text-sm text-gray-500 hover:text-blue-600 transition-colors">
            ← Back to Login
          </Link>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            Super Admin 2FA
          </span>
        </div>

        <div className="w-full max-w-sm mx-auto my-auto py-4">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-900 mb-1">
              Two-Factor <span className="text-blue-600">Verification</span>
            </h1>
            <p className="text-sm text-gray-500">
              {needsSetup
                ? "Set up an authenticator app for this admin account. You will need it at every sign-in."
                : "Enter the 6-digit code from your authenticator app."}
            </p>
          </div>

          <div className="mb-5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
            <span className="text-gray-500">Admin Account:</span>
            <span className="font-mono text-blue-600 font-semibold truncate max-w-[200px]">{pendingAdmin.email || ""}</span>
          </div>

          {needsSetup && (
            <div className="mb-5 p-4 rounded-xl border border-blue-200 bg-blue-50/60 text-xs text-gray-700 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-gray-900">
                <KeyRound className="w-4 h-4 text-blue-600" />
                One-time setup
              </div>
              <ol className="list-decimal pl-4 space-y-1">
                <li>Open your authenticator app and choose <b>Add account → Enter a setup key</b>.</li>
                <li>Account: your email. Key: the code below. Type: time-based.</li>
                <li>Enter the 6-digit code the app shows.</li>
              </ol>
              {enrolling && <p className="text-gray-500">Creating your setup key…</p>}
              {enrollment && (
                <>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 font-mono text-sm tracking-wider text-center select-all break-all">
                    {groupedSecret}
                  </div>
                  <a href={enrollment.otpauthUrl} className="block text-center text-blue-600 font-semibold hover:underline">
                    On this phone? Open in authenticator app
                  </a>
                  <p className="text-gray-500">Keep this key private. Anyone who has it can generate your codes.</p>
                </>
              )}
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label htmlFor="twofa-code" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                <Smartphone className="w-3.5 h-3.5" />
                Authenticator code
              </label>
              <input
                id="twofa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={7}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ""))}
                placeholder="000000"
                autoFocus
                disabled={needsSetup && !enrollment}
                className="w-full text-center tracking-widest font-mono text-xl py-3 rounded-xl bg-white border border-gray-300 text-gray-900 placeholder:text-gray-300 focus:border-blue-500 focus:outline-none transition shadow-sm disabled:bg-slate-50"
              />
            </div>

            <button
              type="submit"
              disabled={loading || (needsSetup && !enrollment)}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99]"
            >
              {loading ? "Verifying…" : needsSetup ? "Confirm & Continue" : "Verify & Continue"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center text-xs text-gray-400 flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span>Lost your phone? Ask a Super Admin to reset your two-factor sign-in.</span>
          </div>
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}
