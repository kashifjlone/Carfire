import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import {
  fetchTenantVehicles,
  fetchTenantLeads,
  fetchTenantAccountingSales,
  fetchTenantTeamMembers,
} from "@/lib/supabase/queries";
import { fetchFinanceOperationsAction } from "@/lib/accounting/ledger-actions";
import { calculateAccountingSummary } from "@/lib/accounting/calculator";
import { calculateTrueNetProfitCents } from "@/lib/accounting/finance-types";
import { calculateDaysInYard } from "@/lib/reports/ageing";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { AdminExecutiveDashboard } from "@/components/admin/AdminExecutiveDashboard";

export const dynamic = "force-dynamic";

export default async function AdminRootPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [
    { vehicles, source },
    { leads },
    sales,
    financeOps,
    branding,
    members,
  ] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    fetchTenantLeads(ctx.dealershipId),
    fetchTenantAccountingSales(ctx.dealershipId),
    fetchFinanceOperationsAction(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
    fetchTenantTeamMembers(ctx.dealershipId),
  ]);

  const metrics = calculateAccountingSummary(sales);
  const totalExpensesCents = financeOps.expenses.reduce((acc, e) => acc + e.amountCents, 0);
  const totalCommissionsCents = financeOps.commissions.reduce((acc, c) => acc + c.commissionCents, 0);
  const trueNetProfitCents = calculateTrueNetProfitCents({
    grossDealerProfitCents: metrics.totalNetProfitCents,
    totalExpensesCents,
    totalCommissionsCents,
  });

  const newLeadsCount = leads.filter((l) => l.stage === "new").length;
  const ageingOver60Count = vehicles.filter(
    (v) => v.availability !== "sold" && calculateDaysInYard(v.created_at) >= 60
  ).length;
  const missingPpsrCount = vehicles.filter((v) => v.ppsr_status === "not_checked").length;
  const draftVehiclesCount = vehicles.filter((v) => v.publication_status === "draft").length;

  return (
    <AdminExecutiveDashboard
      dealershipName={ctx.dealershipName}
      dataSource={source}
      workQueue={{
        newLeadsCount,
        ageingOver60Count,
        missingPpsrCount,
        draftVehiclesCount,
      }}
      kpis={{
        activeInventoryCount: vehicles.length,
        totalSalesCents: metrics.totalGrossSalesCents,
        grossDealerProfitCents: metrics.totalNetProfitCents,
        totalExpensesCents,
        totalCommissionsCents,
        trueNetProfitCents,
        soldUnitsCount: sales.length,
      }}
      recentSales={sales.map((s) => ({
        invoiceNumber: s.invoiceNumber,
        label: `${s.year} ${s.make} ${s.model}`,
        salePriceCents: s.salePriceCents,
        grossMarginCents: s.grossMarginCents,
        saleDate: s.saleDate,
      }))}
      onboardingStatus={{
        hasLogoOrColor: Boolean(branding.logoUrl || branding.primaryColor !== "#2563eb"),
        hasBankDetails: Boolean(branding.bankBsb && branding.bankAccountNumber),
        hasVehicles: vehicles.length > 0,
        hasTeam: members.length > 1,
      }}
    />
  );
}
