import { useState, useContext } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  signInWithEmailAndPassword,
  signInWithCustomToken,
  sendPasswordResetEmail,
  setPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { auth } from "../../lib/firebase/config";
import { adminMfaRequest } from "../../lib/adminMfa";
import { AuthContext } from "../../context/AuthContext";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import AuthShell from "../../components/auth/AuthShell";
import { useToast } from "../../context/ToastContext";
import { useSuperAdminAuth } from "../../context/SuperAdminAuthContext";
import { backendUrl } from "../../lib/backend";

export default function SignIn() {
  const navigate = useNavigate();
  const { setUser } = useContext(AuthContext);
  const { success: toastSuccess, error: toastError } = useToast();
  const { login: superAdminLogin } = useSuperAdminAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  // The public demo signs in with a one-time token from the backend; there is
  // no shared password anywhere in the site.
  const handleDemo = async () => {
    if (demoLoading) return;
    setDemoLoading(true);
    try {
      const res = await fetch(backendUrl("/api/public/demo-login"), { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) throw new Error(data.error || "The demo is not available right now.");
      await setPersistence(auth, browserSessionPersistence);
      const cred = await signInWithCustomToken(auth, data.token);
      if (typeof setUser === "function") setUser(cred.user);
      toastSuccess("Welcome to the Bill AI demo!");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toastError(err.message === "Failed to fetch" ? "Could not reach the server. Please try again." : err.message);
    } finally {
      setDemoLoading(false);
    }
  };


  const handlePasswordKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleLogin(e);
    }
  };

  const handleEmailKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!password) {
        document.getElementById("password")?.focus();
      } else {
        handleLogin(e);
      }
    }
  };

  // Same message whether or not the email has an account (no account lookup).
  const handleForgotPassword = async () => {
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      toastError("Enter your email address above, then tap Forgot the password.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, address);
    } catch (err) {
      if (err?.code === "auth/too-many-requests") {
        toastError("Too many attempts. Please try again later.");
        return;
      }
    }
    toastSuccess("If an account exists for that email, a password reset link is on its way.");
  };

  const handleLogin = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (loading) return;

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      toastError("Please enter your email address.");
      return;
    }
    if (!password) {
      toastError("Please enter your password.");
      return;
    }

    setLoading(true);

    try {
      // 1. Platform admins are whoever has an active adminUsers/{uid} doc. That
      //    collection is unreadable until 2FA, so the backend answers whether
      //    this account is an admin (403 for everyone else).
      if (!trimmedEmail.toLowerCase().startsWith("wh.")) {
        let isPlatformAdmin = false;
        try {
          await setPersistence(auth, browserSessionPersistence);
          await signInWithEmailAndPassword(auth, trimmedEmail, password);
          isPlatformAdmin = (await adminMfaRequest("status")).isAdmin === true;
        } catch {
          // Wrong password etc.: the owner sign-in below shows the friendly error.
        }
        if (isPlatformAdmin) {
          try {
            const res = await superAdminLogin(trimmedEmail, password, true);
            navigate(res?.require2FA ? "/super-admin/2fa" : "/super-admin/dashboard", { replace: true });
          } catch (saErr) {
            toastError(saErr.message || "Failed to sign into Super Admin Portal.");
          }
          setLoading(false);
          return;
        }
      }

      // Warehouse ("wh.") accounts belonged to the retired POS app.
      if (trimmedEmail.toLowerCase().startsWith("wh.")) {
        toastError("Warehouse accounts are no longer supported. Sign in with the business owner account.");
        setLoading(false);
        return;
      }

      // 2. Standard Firebase login for business owners.
      try {
        await setPersistence(auth, browserSessionPersistence);
        const userCred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        const loggedUser = userCred.user;

        // AuthContext onAuthStateChanged picks up the real Firebase user automatically.
        // No localStorage auth writes — Firebase SDK manages session persistence.
        if (typeof setUser === "function") {
          setUser(loggedUser);
        }

        toastSuccess("Admin signed in successfully!");
        navigate("/dashboard", { replace: true });
      } catch (fbErr) {
        console.error("Firebase sign in error:", fbErr);
        toastError(
          fbErr.code === "auth/invalid-credential" || fbErr.code === "auth/user-not-found"
            ? "Invalid email or password. Please check your credentials."
            : fbErr.message || "Sign in failed."
        );
      }
    } catch (err) {
      console.error("Sign in error:", err);
      toastError(err.message || "Sign in failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const nav = (
    <span className="flex items-center gap-2 text-slate-500">
      <span className="hidden sm:inline">Need an account?</span>
      <Link to="/signup" className="font-semibold text-slate-900 border border-slate-300 px-3.5 py-1.5 rounded-xl hover:bg-slate-50 transition-colors">
        Request access
      </Link>
    </span>
  );

  return (
    <AuthShell mode="signin" nav={nav}>
    {/* Form */}
    <div className="w-full max-w-sm">
      {/* Logo + heading */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          Sign in to{" "}
          <span className="text-blue-600">Bill AI</span>
        </h1>
        <p className="text-sm text-gray-500">
          Explore the demo, or sign in with the account we set up for you.
        </p>
      </div>

      {/* Demo */}
      <button
        type="button"
        onClick={handleDemo}
        disabled={demoLoading || loading}
        className="group relative w-full overflow-hidden rounded-2xl bg-slate-900 px-5 py-4 text-left text-white transition-colors hover:bg-blue-600 disabled:opacity-70 disabled:cursor-wait cursor-pointer"
      >
        <span className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-blue-500/40 blur-2xl transition-transform duration-500 group-hover:scale-150" />
        <span className="relative flex items-center justify-between gap-4">
          <span>
            <span className="block text-base font-semibold">{demoLoading ? "Opening the demo…" : "Try the live demo"}</span>
            <span className="block text-xs text-white/70">A sample business with invoices, payments and reports. No sign-up.</span>
          </span>
          {demoLoading ? (
            <svg className="h-5 w-5 shrink-0 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <span className="shrink-0 text-xl transition-transform group-hover:translate-x-1">→</span>
          )}
        </span>
      </button>

      <div className="my-6 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-slate-400">
        <span className="h-px flex-1 bg-slate-200" /> Have an account? <span className="h-px flex-1 bg-slate-200" />
      </div>

      <form onSubmit={handleLogin} className="space-y-4" noValidate>
        {/* Email */}
        <div>
          <label
            htmlFor="email"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1"
          >
            Email Address
          </label>
          <input
            id="email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={handleEmailKeyDown}
            type="text"
            autoComplete="username"
            className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm placeholder:text-gray-400 focus:border-blue-500 transition-colors"
            placeholder="name@company.com"
            required
          />
        </div>

        {/* Password */}
        <div>
          <label
            htmlFor="password"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={handlePasswordKeyDown}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="w-full rounded-xl border border-gray-300 px-4 py-3 pr-11 text-sm placeholder:text-gray-400 focus:border-blue-500 transition-colors"
              placeholder="Password"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
            >
              {showPassword ? (
                <EyeSlashIcon className="h-5 w-5" />
              ) : (
                <EyeIcon className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Forgot password */}
        <div className="text-right">
          <button
            type="button"
            onClick={handleForgotPassword}
            className="text-sm font-semibold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
          >
            Forgot the password?
          </button>
        </div>

        {/* Login button */}
        <button
          id="login-button"
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-blue-600 py-3 text-white font-semibold hover:bg-blue-700 transition-colors text-sm disabled:opacity-60 disabled:cursor-not-allowed shadow-sm active:scale-[0.99]"
        >
          {loading ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white inline-block mr-2" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Signing in…</span>
            </>
          ) : (
            "Sign in →"
          )}
        </button>
      </form>
    </div>
    </AuthShell>
  );
}
