import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantAccountingSales } from "@/lib/supabase/queries";
import { fetchFinanceOperationsAction } from "@/lib/accounting/ledger-actions";
import { buildCashFlowEntries } from "@/lib/accounting/cash-flow";
import { CashFlowLedgerView } from "@/components/admin/CashFlowLedgerView";

export const dynamic = "force-dynamic";

export default async function AdminCashFlowPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [sales, financeOps] = await Promise.all([
    fetchTenantAccountingSales(ctx.dealershipId),
    fetchFinanceOperationsAction(ctx.dealershipId),
  ]);

  const summary = buildCashFlowEntries({
    sales,
    deposits: financeOps.deposits,
    expenses: financeOps.expenses,
    commissions: financeOps.commissions,
  });

  return <CashFlowLedgerView summary={summary} />;
}
