import React from "react";
import { formatAud } from "@/lib/utils";
import { DollarSign, Landmark, TrendingUp, Receipt, ShieldCheck } from "lucide-react";
import { AccountingLedgerTable } from "@/components/admin/AccountingLedgerTable";
import { FinanceOperationsPanel } from "@/components/admin/FinanceOperationsPanel";
import { calculateAccountingSummary } from "@/lib/accounting/calculator";
import { calculateTrueNetProfitCents } from "@/lib/accounting/finance-types";
import { fetchFinanceOperationsAction } from "@/lib/accounting/ledger-actions";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantAccountingSales } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { getEffectiveBranchScope } from "@/lib/branches/scope";

export const dynamic = "force-dynamic";

export default async function AdminAccountingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [allSales, financeOps, branding, branchScope] = await Promise.all([
    fetchTenantAccountingSales(ctx.dealershipId),
    fetchFinanceOperationsAction(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
    getEffectiveBranchScope({
      userId: ctx.userId,
      dealershipId: ctx.dealershipId,
      role: ctx.role,
    }),
  ]);

  const sales = branchScope.activeBranch
    ? allSales.filter((s) =>
        s.branchName.toLowerCase().includes(branchScope.activeBranch!.name.toLowerCase()) ||
        branchScope.activeBranch!.name.toLowerCase().includes(s.branchName.toLowerCase())
      )
    : allSales;
  const metrics = calculateAccountingSummary(sales);
  const totalExpensesCents = financeOps.expenses.reduce((acc, e) => acc + e.amountCents, 0);
  const totalCommissionsCents = financeOps.commissions.reduce((acc, c) => acc + c.commissionCents, 0);
  const trueNetProfitCents = calculateTrueNetProfitCents({
    grossDealerProfitCents: metrics.totalNetProfitCents,
    totalExpensesCents,
    totalCommissionsCents,
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-black tracking-tight">Accounting & BAS General Ledger</h1>
        <p className="text-sm text-slate-500 mt-1">
          Quarterly vehicle sales, GST Margin Scheme calculations, and 1-click Xero / MYOB exports.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Total Sales */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Vehicle Sales
            </span>
            <span className="w-7 h-7 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <DollarSign className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-black tabular-nums mt-2 text-slate-900 dark:text-slate-100">
            {formatAud(metrics.totalGrossSalesCents)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {sales.length} vehicle{sales.length === 1 ? "" : "s"} settled
          </div>
        </div>

        {/* GST Payable (BAS 1A) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              GST Payable (BAS 1A)
            </span>
            <span className="w-7 h-7 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Landmark className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-black tabular-nums mt-2 text-purple-600 dark:text-purple-400">
            {formatAud(metrics.totalGstPayableCents)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">ATO Business Activity Statement</div>
        </div>

        {/* Total Acquisitions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Acquisitions (COGS)
            </span>
            <span className="w-7 h-7 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Receipt className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-black tabular-nums mt-2 text-slate-900 dark:text-slate-100">
            {formatAud(metrics.totalVehicleAcquisitionsCents)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Total stock cost basis</div>
        </div>

        {/* Net Profit Margin */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Net Dealer Margin
            </span>
            <span className="w-7 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-black tabular-nums mt-2 text-emerald-600 dark:text-emerald-400">
            {formatAud(metrics.totalNetProfitCents)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">After GST liability deducted</div>
        </div>
      </div>

      {/* Sleek Compact ATO Margin Scheme Compliance Strip */}
      <div className="px-4 py-3 rounded-2xl bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-white dark:from-slate-900 dark:via-blue-950/30 dark:to-slate-900 border border-blue-200/80 dark:border-blue-900/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="text-xs min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                ATO Margin Scheme Compliance Active
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800">
                Division 75
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              Private non-GST acquisitions calculate GST solely on gross margin; auction tax-invoice purchases apply full 10% GST.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-950/70 border border-blue-200/70 dark:border-blue-900/60 text-[11px] font-mono font-bold text-slate-800 dark:text-blue-200 whitespace-nowrap self-start lg:self-center shrink-0">
          <span className="text-slate-400 font-sans font-semibold">Formula:</span>
          <span>(Sale − Cost) ÷ 11</span>
        </div>
      </div>

      {/* Ledger Table */}
      <AccountingLedgerTable
        sales={sales}
        dealershipId={ctx.dealershipId}
        branding={branding}
        dealershipName={ctx.dealershipName}
      />

      {/* True Net Profit Summary Banner */}
      <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 text-xs">
        <div>
          <div className="text-slate-400 uppercase font-bold tracking-wider text-[10px]">
            True Net Profit (After Yard Overheads &amp; Commissions)
          </div>
          <div className="text-xl font-black text-emerald-400 mt-0.5">{formatAud(trueNetProfitCents)}</div>
        </div>
        <div className="flex gap-6 text-slate-300">
          <span>Overheads: <strong className="text-rose-400">-{formatAud(totalExpensesCents)}</strong></span>
          <span>Commissions: <strong className="text-indigo-400">-{formatAud(totalCommissionsCents)}</strong></span>
        </div>
      </div>

      {/* Yard Expenses, Holding Deposits & Commissions */}
      <FinanceOperationsPanel dealershipId={ctx.dealershipId} initialData={financeOps} />
    </div>
  );
}
