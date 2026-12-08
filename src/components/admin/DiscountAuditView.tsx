"use client";

import React, { useState } from "react";
import { BadgePercent, UserCheck, AlertTriangle, CheckCircle2, Search } from "lucide-react";
import { formatAud } from "@/lib/utils";
import type { DiscountAuditRow, SalespersonStatementRow } from "@/lib/accounting/discount-audit";

export function DiscountAuditView({
  auditRows,
  statements,
}: {
  auditRows: DiscountAuditRow[];
  statements: SalespersonStatementRow[];
}) {
  const [query, setQuery] = useState("");
  const [onlyLowMargin, setOnlyLowMargin] = useState(false);

  const filteredAudit = auditRows.filter((row) => {
    const matchesQ =
      !query.trim() ||
      row.invoiceNumber.toLowerCase().includes(query.toLowerCase()) ||
      row.vehicleTitle.toLowerCase().includes(query.toLowerCase()) ||
      row.branchName.toLowerCase().includes(query.toLowerCase());
    const matchesMargin = !onlyLowMargin || row.status === "low_margin";
    return matchesQ && matchesMargin;
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight">
          Discount Audit &amp; Salesperson Pay Statement
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Monitor deal margin erosion, trade-in offsets, staff discount caps, and monthly commission payouts.
        </p>
      </div>

      {/* Salesperson Commission & Salary Statements */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 text-sm font-bold">
          <UserCheck className="w-4 h-4 text-purple-600" />
          <span>Salesperson Compensation &amp; Discount Caps</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3 px-5">Staff Member</th>
                <th className="py-3 px-5">Discount Cap</th>
                <th className="py-3 px-5">Comm. Rate</th>
                <th className="py-3 px-5">Deals</th>
                <th className="py-3 px-5">Commissions Earned</th>
                <th className="py-3 px-5">Base Salary / Mo</th>
                <th className="py-3 px-5 text-right">Est. Total Pay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {statements.map((s) => (
                <tr key={s.staffId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                  <td className="py-3.5 px-5 font-bold">
                    <div>{s.name}</div>
                    <div className="text-[10px] uppercase text-slate-400">{s.role}</div>
                  </td>
                  <td className="py-3.5 px-5 font-mono">
                    {s.role === "owner" || s.role === "admin"
                      ? "Unlimited"
                      : `${formatAud(s.maxDiscountCents)} / ${s.maxDiscountPct}%`}
                  </td>
                  <td className="py-3.5 px-5 font-mono">
                    {(s.commissionRateBps / 100).toFixed(2)}%
                  </td>
                  <td className="py-3.5 px-5 font-bold">{s.dealsCount}</td>
                  <td className="py-3.5 px-5 font-bold text-indigo-600 dark:text-indigo-400">
                    {formatAud(s.commissionsEarnedCents)}
                    <span className="block text-[10px] text-slate-400 font-normal">
                      Paid: {formatAud(s.commissionsPaidCents)}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 font-mono">{formatAud(s.monthlySalaryCents)}</td>
                  <td className="py-3.5 px-5 text-right font-black text-emerald-600 dark:text-emerald-400">
                    {formatAud(s.totalMonthlyEstimateCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Deal Margin & Discount Audit Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <BadgePercent className="w-4 h-4 text-amber-600" />
            <span>Deal Margin &amp; Trade-In Audit</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search invoice or car..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={onlyLowMargin}
                onChange={(e) => setOnlyLowMargin(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Low Margin Only (&lt;8%)</span>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3 px-5">Invoice #</th>
                <th className="py-3 px-5">Vehicle</th>
                <th className="py-3 px-5">Branch</th>
                <th className="py-3 px-5">Drive-Away Sale</th>
                <th className="py-3 px-5">Trade-In Offset</th>
                <th className="py-3 px-5">Gross Margin</th>
                <th className="py-3 px-5 text-right">Audit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAudit.map((row) => (
                <tr key={row.invoiceNumber} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                  <td className="py-3.5 px-5 font-mono font-bold">
                    <div>{row.invoiceNumber}</div>
                    <div className="text-[10px] text-slate-400 font-sans">{row.saleDate}</div>
                  </td>
                  <td className="py-3.5 px-5 font-semibold">{row.vehicleTitle}</td>
                  <td className="py-3.5 px-5 text-slate-500">{row.branchName}</td>
                  <td className="py-3.5 px-5 font-bold">{formatAud(row.salePriceCents)}</td>
                  <td className="py-3.5 px-5 font-mono text-slate-500">
                    {row.tradeInAllowanceCents > 0 ? formatAud(row.tradeInAllowanceCents) : "—"}
                  </td>
                  <td className="py-3.5 px-5 font-bold">
                    {formatAud(row.grossMarginCents)}{" "}
                    <span className="text-[11px] text-slate-400 font-mono">
                      ({row.marginPct}%)
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    {row.status === "low_margin" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Low Margin</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Healthy</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
