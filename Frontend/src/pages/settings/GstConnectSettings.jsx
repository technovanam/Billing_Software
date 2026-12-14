import React, { useCallback, useContext, useEffect, useState } from "react";
import { ShieldCheck, Loader2, Trash2, KeyRound } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { authJsonHeaders } from "../../lib/authHeaders";
import { backendUrl } from "../../lib/backend";

// Your own GST logins for e-invoicing (IRN) and GSTR-1 upload. They are sent
// to the server once and kept there (the password encrypted); this page can
// never read them back. The GSTIN is always the one in your business profile.
async function api(method, path, body) {
  const res = await fetch(backendUrl(path), { method, headers: await authJsonHeaders(), body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

const input = "w-full px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function GstConnectSettings() {
  const { user } = useContext(AuthContext);
  const { success, error: toastError } = useToast();
  const isOwner = user?.role === "owner" || !user?.role;
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [einv, setEinv] = useState({ username: "", password: "" });
  const [gstrUser, setGstrUser] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await api("GET", "/api/gst/credentials"));
    } catch (e) {
      toastError(e.message === "Failed to fetch" ? "Could not reach the server." : e.message);
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (key, fn, done) => {
    setBusy(key);
    try {
      await fn();
      success(done);
      await load();
    } catch (e) {
      toastError(e.message === "Failed to fetch" ? "Could not reach the server." : e.message);
    } finally {
      setBusy("");
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-gray-500 p-6"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>;
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="p-4 rounded-xl bg-blue-50 border border-blue-100 text-sm text-blue-900 flex gap-3">
        <ShieldCheck className="w-5 h-5 flex-shrink-0 text-blue-600" />
        <div>
          These are <b>your own</b> GST logins. They are stored on our server (the password encrypted) and used only for your GSTIN
          {status?.gstin ? <> (<span className="font-mono">{status.gstin}</span>)</> : null}. Nobody else can use them, and they never come back to the browser.
          {!status?.gstin && <div className="mt-1 font-semibold">Add your GSTIN in Settings → Business first.</div>}
        </div>
      </div>

      <section className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
        <h3 className="font-bold text-gray-900 flex items-center gap-2"><KeyRound className="w-4 h-4 text-blue-600" /> E-invoice (IRN)</h3>
        <p className="text-sm text-gray-500">
          Create an API user on the e-invoice portal (einvoice1.gst.gov.in → API Registration → Through GSP) and enter it here.
          {!status?.einvoiceConfigured && " E-invoicing is not switched on for this server yet."}
        </p>
        {status?.einvoice ? (
          <div className="flex items-center justify-between text-sm bg-gray-50 rounded-lg p-3">
            <span>Saved for API user <b>{status.einvoice.username}</b></span>
            {isOwner && (
              <button disabled={!!busy} onClick={() => run("del-einv", () => api("DELETE", "/api/gst/credentials/einvoice"), "E-invoice login removed.")} className="flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold disabled:opacity-50">
                <Trash2 className="w-4 h-4" /> Remove
              </button>
            )}
          </div>
        ) : null}
        {isOwner && (
          <div className="grid sm:grid-cols-2 gap-3">
            <input className={input} placeholder="API username" autoComplete="off" value={einv.username} onChange={(e) => setEinv({ ...einv, username: e.target.value.trim() })} />
            <input className={input} placeholder="API password" type="password" autoComplete="new-password" value={einv.password} onChange={(e) => setEinv({ ...einv, password: e.target.value })} />
            <button
              disabled={!!busy || !einv.username || !einv.password || !status?.gstin || !status?.canStoreSecrets}
              onClick={() => run("einv", async () => { await api("PUT", "/api/gst/credentials/einvoice", einv); setEinv({ username: "", password: "" }); }, "E-invoice login saved.")}
              className="sm:col-span-2 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {busy === "einv" ? "Saving…" : status?.einvoice ? "Replace e-invoice login" : "Save e-invoice login"}
            </button>
            {!status?.canStoreSecrets && <p className="sm:col-span-2 text-xs text-amber-700">The server is not set up to store passwords yet.</p>}
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
        <h3 className="font-bold text-gray-900 flex items-center gap-2"><KeyRound className="w-4 h-4 text-blue-600" /> GST returns (GSTR-1 upload)</h3>
        <p className="text-sm text-gray-500">
          Your GST portal username. Each upload asks for an OTP sent to your registered mobile; no password is stored.
          {!status?.returnsConfigured && " Return upload is not switched on for this server yet."}
        </p>
        {status?.gstr ? (
          <div className="flex items-center justify-between text-sm bg-gray-50 rounded-lg p-3">
            <span>Saved for GST portal user <b>{status.gstr.username}</b></span>
            {isOwner && (
              <button disabled={!!busy} onClick={() => run("del-gstr", () => api("DELETE", "/api/gst/credentials/gstr"), "GST portal username removed.")} className="flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold disabled:opacity-50">
                <Trash2 className="w-4 h-4" /> Remove
              </button>
            )}
          </div>
        ) : null}
        {isOwner && (
          <div className="flex gap-3">
            <input className={input} placeholder="GST portal username" autoComplete="off" value={gstrUser} onChange={(e) => setGstrUser(e.target.value.trim())} />
            <button
              disabled={!!busy || !gstrUser || !status?.gstin}
              onClick={() => run("gstr", async () => { await api("PUT", "/api/gst/credentials/gstr", { username: gstrUser }); setGstrUser(""); }, "GST portal username saved.")}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {busy === "gstr" ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
