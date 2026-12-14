// Shared building blocks for the Books & Statements reports.
import { Download, CheckCircle2, AlertTriangle } from "lucide-react";
import { money } from "./reportFormat.js";

export function Card({ title, actions, children }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-200">
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        <div className="flex items-center gap-2">{actions}</div>
      </div>
      {children}
    </div>
  );
}

export function CsvButton({ onClick }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
      <Download className="w-3.5 h-3.5" /> Export CSV
    </button>
  );
}

export function BalanceBadge({ ok, label }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
      {label}
    </span>
  );
}

export function PlRow({ label, value, bold, indent }) {
  return (
    <div className={`flex justify-between py-1.5 ${bold ? "font-bold text-gray-900" : "text-gray-700"} ${indent ? "pl-4 text-sm" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{money(value)}</span>
    </div>
  );
}
