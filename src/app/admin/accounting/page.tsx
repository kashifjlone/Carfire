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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Sales */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Total Vehicle Sales</span>
            <DollarSign className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-slate-900 dark:text-slate-100">
            {formatAud(metrics.totalGrossSalesCents)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{sales.length} vehicles settled this quarter</div>
        </div>

        {/* GST Payable (BAS 1A) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">GST on Sales (BAS 1A)</span>
            <Landmark className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-purple-600 dark:text-purple-400">
            {formatAud(metrics.totalGstPayableCents)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">ATO Business Activity Statement</div>
        </div>

        {/* Total Acquisitions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Vehicle Acquisitions (COGS)</span>
            <Receipt className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-slate-900 dark:text-slate-100">
            {formatAud(metrics.totalVehicleAcquisitionsCents)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Cost of vehicles purchased</div>
        </div>

        {/* Net Profit Margin */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Net Dealer Margin (Profit)</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
            {formatAud(metrics.totalNetProfitCents)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">After GST liability deducted</div>
        </div>
      </div>

      {/* ATO Margin Scheme Compliance Card */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50 dark:from-slate-900 dark:via-blue-950/30 dark:to-purple-950/20 border border-blue-200 dark:border-blue-900/60 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <div className="font-bold text-slate-900 dark:text-slate-100">
            Australian Taxation Office (ATO) Margin Scheme Compliance Activated (Division 75)
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            When acquiring second-hand vehicles from private individuals (non-GST registered), GST is calculated solely on your gross margin: <strong>(Sale Price - Acquisition Cost) ÷ 11</strong>. For vehicles purchased from auctions with tax invoices, full taxable supply applies.
          </p>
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
