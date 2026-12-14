import React, { useState } from "react";
import { sendEmailVerification } from "firebase/auth";
import { MailWarning, Lock, AlertTriangle } from "lucide-react";
import { auth } from "../lib/firebase/config";
import { useCompanyProfile } from "../context/CompanyProfileContext";

// Banners for account states the server enforces:
// - email not verified: PDFs, e-invoices, AI and online payments are refused;
// - subscription ended ("Suspended"): data is read-only (firestore.rules);
// - "Expired": the grace period before suspension.
export default function AccountNotice() {
  const { companyProfile } = useCompanyProfile();
  const [verified, setVerified] = useState(() => auth.currentUser?.emailVerified !== false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const resend = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setMessage("");
    try {
      await sendEmailVerification(auth.currentUser);
      setSent(true);
    } catch (err) {
      setMessage(err?.code === "auth/too-many-requests" ? "Please wait a few minutes before asking again." : "Could not send the email. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // After clicking the link in the email: refresh the session so the server
  // sees the verified email.
  const recheck = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setMessage("");
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        setVerified(true);
      } else {
        setMessage("Not verified yet. Open the link in the email first.");
      }
    } finally {
      setBusy(false);
    }
  };

  const status = companyProfile?.status;
  const banners = [];

  if (status === "Suspended") {
    banners.push(
      <div key="suspended" className="mb-4 p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
        <Lock className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <span>
          <b>Your subscription has ended.</b> Your data is read-only: you can view and export it, but not create or change records. Renew your plan to continue.
        </span>
      </div>
    );
  } else if (status === "Expired") {
    banners.push(
      <div key="expired" className="mb-4 p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-sm flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <span>
          <b>Your subscription has expired.</b> Renew within the grace period to avoid your account becoming read-only.
        </span>
      </div>
    );
  }

  if (!verified && auth.currentUser) {
    banners.push(
      <div key="verify" className="mb-4 p-3 rounded-lg border border-blue-200 bg-blue-50 text-blue-900 text-sm flex flex-wrap items-center gap-2">
        <MailWarning className="w-4 h-4 flex-shrink-0" />
        <span className="flex-1 min-w-[200px]">
          <b>Verify your email</b> ({auth.currentUser.email}) to download PDFs, generate e-invoices, use the AI assistant and take online payments.
          {sent && " A new link has been sent."}
          {message && ` ${message}`}
        </span>
        <button type="button" disabled={busy} onClick={resend} className="px-3 py-1.5 rounded-md bg-white border border-blue-200 font-semibold hover:bg-blue-100 disabled:opacity-60">
          Resend link
        </button>
        <button type="button" disabled={busy} onClick={recheck} className="px-3 py-1.5 rounded-md bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">
          I&apos;ve verified it
        </button>
      </div>
    );
  }

  return banners.length ? <>{banners}</> : null;
}
