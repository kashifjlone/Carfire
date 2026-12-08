"use client";

import React, { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Landmark,
  Printer,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import { exportCashFlowCsv, type CashFlowSummary } from "@/lib/accounting/cash-flow";

type ColumnKey = "date" | "type" | "description" | "reference" | "inflow" | "outflow" | "balance";

const COLUMN_LABELS: Record<ColumnKey, string> = {
  date: "Date",
  type: "Type",
  description: "Description",
  reference: "Reference",
  inflow: "Inflow",
  outflow: "Outflow",
  balance: "Running Balance",
};

export function CashFlowLedgerView({ summary }: { summary: CashFlowSummary }) {
  const [search, setSearch] = useState("");
  const [flowFilter, setFlowFilter] = useState<"all" | "inflow" | "outflow">("all");
  const [cols, setCols] = useState<Record<ColumnKey, boolean>>({
    date: true,
    type: true,
    description: true,
    reference: true,
    inflow: true,
    outflow: true,
    balance: true,
  });

  const filtered = summary.entries.filter((e) => {
    const matchesQ =
      !search.trim() ||
      e.description.toLowerCase().includes(search.toLowerCase()) ||
      e.reference.toLowerCase().includes(search.toLowerCase()) ||
      e.typeLabel.toLowerCase().includes(search.toLowerCase());
    const matchesFlow =
      flowFilter === "all" ||
      (flowFilter === "inflow" && e.inflowCents > 0) ||
      (flowFilter === "outflow" && e.outflowCents > 0);
    return matchesQ && matchesFlow;
  });

  const handleDownloadCsv = () => {
    const csv = exportCashFlowCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `carfire-cash-flow-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Unified Cash Flow Ledger</h1>
          <p className="text-sm text-slate-500 mt-1">
            Chronological inflows, holding deposits, yard expenses, and commission payouts.
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export CSV / Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Cash Inflows</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            {formatAud(summary.totalInflowCents)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Cash Outflows</span>
            <ArrowUpRight className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1">
            {formatAud(summary.totalOutflowCents)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Net Running Cash Flow</span>
            <Landmark className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-blue-600 mt-1">
            {formatAud(summary.netCashFlowCents)}
          </div>
        </div>
      </div>

      {/* Filters & Column Toggles */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search ledger..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <select
              value={flowFilter}
              onChange={(e) => setFlowFilter(e.target.value as "all" | "inflow" | "outflow")}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Movements</option>
              <option value="inflow">Inflows Only</option>
              <option value="outflow">Outflows Only</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {(Object.keys(COLUMN_LABELS) as ColumnKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setCols((prev) => ({ ...prev, [key]: !prev[key] }))}
                className={`px-2 py-1 rounded-lg font-semibold border transition ${
                  cols[key]
                    ? "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"
                }`}
              >
                {COLUMN_LABELS[key]}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
              <tr>
                {cols.date && <th className="py-3 px-4">Date</th>}
                {cols.type && <th className="py-3 px-4">Type</th>}
                {cols.description && <th className="py-3 px-4">Description</th>}
                {cols.reference && <th className="py-3 px-4">Reference</th>}
                {cols.inflow && <th className="py-3 px-4 text-right">Inflow</th>}
                {cols.outflow && <th className="py-3 px-4 text-right">Outflow</th>}
                {cols.balance && <th className="py-3 px-4 text-right">Balance</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                  {cols.date && <td className="py-3 px-4 font-mono">{row.date}</td>}
                  {cols.type && (
                    <td className="py-3 px-4 font-semibold">{row.typeLabel}</td>
                  )}
                  {cols.description && <td className="py-3 px-4">{row.description}</td>}
                  {cols.reference && (
                    <td className="py-3 px-4 font-mono text-slate-500">{row.reference}</td>
                  )}
                  {cols.inflow && (
                    <td className="py-3 px-4 text-right font-bold text-emerald-600">
                      {row.inflowCents > 0 ? formatAud(row.inflowCents) : "—"}
                    </td>
                  )}
                  {cols.outflow && (
                    <td className="py-3 px-4 text-right font-bold text-rose-600">
                      {row.outflowCents > 0 ? `-${formatAud(row.outflowCents)}` : "—"}
                    </td>
                  )}
                  {cols.balance && (
                    <td className="py-3 px-4 text-right font-mono font-black">
                      {formatAud(row.runningBalanceCents)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
