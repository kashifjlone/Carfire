import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantAccountingSales } from "@/lib/supabase/queries";
import { fetchFinanceOperationsAction } from "@/lib/accounting/ledger-actions";
import { buildCashFlowEntries } from "@/lib/accounting/cash-flow";
import { CashFlowLedgerView } from "@/components/admin/CashFlowLedgerView";
import { getEffectiveBranchScope } from "@/lib/branches/scope";

export const dynamic = "force-dynamic";

export default async function AdminCashFlowPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [allSales, financeOps, branchScope] = await Promise.all([
    fetchTenantAccountingSales(ctx.dealershipId),
    fetchFinanceOperationsAction(ctx.dealershipId),
    getEffectiveBranchScope({
      userId: ctx.userId,
      dealershipId: ctx.dealershipId,
      role: ctx.role,
    }),
  ]);

  const sales = branchScope.activeBranch
    ? allSales.filter(
        (s) =>
          s.branchName.toLowerCase().includes(branchScope.activeBranch!.name.toLowerCase()) ||
          branchScope.activeBranch!.name.toLowerCase().includes(s.branchName.toLowerCase())
      )
    : allSales;

  const summary = buildCashFlowEntries({
    sales,
    deposits: financeOps.deposits,
    expenses: financeOps.expenses,
    commissions: financeOps.commissions,
  });

  return <CashFlowLedgerView summary={summary} />;
}
