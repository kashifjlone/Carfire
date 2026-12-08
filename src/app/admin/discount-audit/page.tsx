import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantAccountingSales, fetchTenantTeamMembers } from "@/lib/supabase/queries";
import { fetchFinanceOperationsAction } from "@/lib/accounting/ledger-actions";
import {
  buildDiscountAuditRows,
  buildSalespersonStatements,
} from "@/lib/accounting/discount-audit";
import { DiscountAuditView } from "@/components/admin/DiscountAuditView";

export const dynamic = "force-dynamic";

export default async function AdminDiscountAuditPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [sales, members, financeOps] = await Promise.all([
    fetchTenantAccountingSales(ctx.dealershipId),
    fetchTenantTeamMembers(ctx.dealershipId),
    fetchFinanceOperationsAction(ctx.dealershipId),
  ]);

  const auditRows = buildDiscountAuditRows(sales);
  const statements = buildSalespersonStatements(members, financeOps.commissions);

  return <DiscountAuditView auditRows={auditRows} statements={statements} />;
}
