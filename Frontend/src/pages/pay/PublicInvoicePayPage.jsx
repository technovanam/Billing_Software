import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { backendUrl } from "../../lib/backend";

// Older payment links and printed PDFs: /pay/{ownerUid}/{invoiceDocId}.
// The server swaps that pair for the invoice's payment token and the secure
// token page (/pay/{token}) takes the payment. Links that only carry an
// invoice number (/pay/invoice/008_2026-27) are not honoured any more: invoice
// numbers are easy to guess, so they would expose other customers' invoices.
export default function PublicInvoicePayPage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  useEffect(() => {
    const segments = window.location.pathname.split("/").filter(Boolean); // ["pay", uid, id]
    const invoiceId = decodeURIComponent(segments.slice(2).join("/"));
    if (!userId || userId === "invoice" || !invoiceId) {
      setError("This payment link is out of date. Please ask the business to send you a new payment link.");
      return;
    }
    const params = new URLSearchParams({ uid: userId, id: invoiceId });
    fetch(backendUrl(`/api/public/payment/resolve?${params}`))
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.token) navigate(`/pay/${body.token}`, { replace: true });
        else setError(body.error || "Invoice not found or link has expired.");
      })
      .catch(() => setError("Failed to connect to the payment server. Please try again."));
  }, [userId, navigate]);

  if (!error) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-4" />
        <p className="text-gray-600 font-medium">Opening secure payment page…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center border border-gray-100">
        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle size={32} />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Payment link unavailable</h2>
        <p className="text-gray-600 text-sm mb-6">{error}</p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="px-5 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition"
        >
          Go to Homepage
        </button>
      </div>
    </div>
  );
}
