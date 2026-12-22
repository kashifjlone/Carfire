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
import { calculateDaysInYard, classifyAgeingBucket } from "@/lib/reports/ageing";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { getDealershipEntitlements } from "@/lib/billing/entitlements";
import { getEffectiveBranchScope } from "@/lib/branches/scope";
import { getDealershipDomainsAction } from "@/lib/domains/actions";
import { AdminExecutiveDashboard } from "@/components/admin/AdminExecutiveDashboard";

export const dynamic = "force-dynamic";

export default async function AdminRootPage() {
  const ctx = await getAuthenticatedTenantContext();
  const branchScope = await getEffectiveBranchScope({
    userId: ctx.userId,
    dealershipId: ctx.dealershipId,
    role: ctx.role,
  });

  const selectedBranchId =
    branchScope.effectiveBranchId &&
    branchScope.effectiveBranchId !== "all" &&
    branchScope.effectiveBranchId !== "none"
      ? branchScope.effectiveBranchId
      : null;

  const [
    { vehicles: rawVehicles, source },
    { leads: rawLeads },
    sales,
    financeOps,
    branding,
    members,
    entitlements,
    domains,
  ] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    fetchTenantLeads(ctx.dealershipId, selectedBranchId),
    fetchTenantAccountingSales(ctx.dealershipId),
    fetchFinanceOperationsAction(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
    fetchTenantTeamMembers(ctx.dealershipId),
    getDealershipEntitlements(ctx.dealershipId),
    getDealershipDomainsAction(ctx.dealershipId),
  ]);

  const vehicles = selectedBranchId
    ? rawVehicles.filter((v) => v.branch_id === selectedBranchId)
    : branchScope.canViewAllBranches
      ? rawVehicles
      : rawVehicles.filter((v) => branchScope.allowedBranchIds.includes(v.branch_id));

  const leads = branchScope.canViewAllBranches
    ? rawLeads
    : rawLeads.filter(
        (l) => !l.vehicleBranchId || branchScope.allowedBranchIds.includes(l.vehicleBranchId)
      );

  const metrics = calculateAccountingSummary(sales);
  const totalExpensesCents = financeOps.expenses.reduce((acc, e) => acc + e.amountCents, 0);
  const totalCommissionsCents = financeOps.commissions.reduce((acc, c) => acc + c.commissionCents, 0);
  const trueNetProfitCents = calculateTrueNetProfitCents({
    grossDealerProfitCents: metrics.totalNetProfitCents,
    totalExpensesCents,
    totalCommissionsCents,
  });

  const activeVehicles = vehicles.filter(
    (v) => v.availability !== "sold" && !v.deleted_at && v.publication_status !== "archived"
  );
  const publishedCount = activeVehicles.filter((v) => v.publication_status === "published").length;
  const newVehiclesCount = activeVehicles.filter((v) => v.condition === "new").length;
  const usedVehiclesCount = activeVehicles.filter((v) => (v.condition || "used") === "used").length;
  const underOfferCount = activeVehicles.filter((v) => v.availability === "under_offer").length;
  const totalRetailStockValueCents = activeVehicles.reduce(
    (sum, v) => sum + v.total_price_cents,
    0
  );

  const newLeadsCount = leads.filter((l) => l.stage === "new").length;
  const contactedLeadsCount = leads.filter((l) => l.stage === "contacted").length;
  const negotiationLeadsCount = leads.filter(
    (l) => l.stage === "test_drive_booked" || l.stage === "negotiating"
  ).length;
  const wonLeadsCount = leads.filter((l) => l.stage === "won").length;

  const ageingOver60Count = activeVehicles.filter(
    (v) => calculateDaysInYard(v.created_at) >= 60
  ).length;
  const missingPpsrCount = activeVehicles.filter((v) => v.ppsr_status === "not_checked").length;
  const draftVehiclesCount = activeVehicles.filter((v) => v.publication_status === "draft").length;

  const ageingBuckets = { fresh: 0, watch: 0, aged: 0, critical: 0 };
  const bodyCounts = new Map<string, number>();
  for (const v of activeVehicles) {
    const days = calculateDaysInYard(v.created_at);
    const bucket = classifyAgeingBucket(days);
    ageingBuckets[bucket] += 1;
    bodyCounts.set(v.body_type, (bodyCounts.get(v.body_type) || 0) + 1);
  }

  const bodyBreakdown = Array.from(bodyCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([bodyType, count]) => ({ bodyType, count }));

  const activeBranches = branchScope.visibleBranches;
  const branchBreakdown = activeBranches
    .map((b) => {
      const branchVehicles = activeVehicles.filter((v) => v.branch_id === b.id);
      return {
        id: b.id,
        name: b.name,
        suburbState: [b.suburb, b.state].filter(Boolean).join(", "),
        vehicleCount: branchVehicles.length,
        stockValueCents: branchVehicles.reduce((sum, v) => sum + v.total_price_cents, 0),
      };
    })
    .sort((a, b) => b.vehicleCount - a.vehicleCount);

  const activeBranchesCount = activeBranches.length;
  const primaryDomain =
    domains.find((d) => d.is_primary)?.hostname ||
    domains.find((d) => d.status === "active")?.hostname ||
    null;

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
        activeInventoryCount: activeVehicles.length,
        publishedCount,
        newVehiclesCount,
        usedVehiclesCount,
        underOfferCount,
        totalRetailStockValueCents,
        totalSalesCents: metrics.totalGrossSalesCents,
        grossDealerProfitCents: metrics.totalNetProfitCents,
        totalExpensesCents,
        totalCommissionsCents,
        trueNetProfitCents,
        soldUnitsCount: sales.length,
      }}
      inventoryInsights={{
        ageingBuckets,
        bodyBreakdown,
        branchBreakdown,
      }}
      leadsFunnel={{
        total: leads.length,
        newCount: newLeadsCount,
        contactedCount: contactedLeadsCount,
        negotiationCount: negotiationLeadsCount,
        wonCount: wonLeadsCount,
      }}
      recentLeads={leads.slice(0, 4).map((l) => ({
        id: l.id,
        name: l.name || "Buyer Enquiry",
        phone: l.phone || l.email || "",
        vehicleTitle: l.vehicleTitle || "General Enquiry",
        stage: l.stage,
        createdAt: l.createdAt,
      }))}
      recentSales={sales.map((s) => ({
        invoiceNumber: s.invoiceNumber,
        label: `${s.year} ${s.make} ${s.model}`,
        salePriceCents: s.salePriceCents,
        grossMarginCents: s.grossMarginCents,
        saleDate: s.saleDate,
      }))}
      platformStatus={{
        planName: entitlements.planName,
        maxVehicles: entitlements.maxVehicles,
        activeBranchesCount,
        maxBranches: entitlements.maxBranches,
        staffCount: members.length,
        primaryDomain,
        hasMetaPixel: Boolean(branding.metaPixelId),
        hasGoogleTag: Boolean(branding.gaMeasurementId),
      }}
      onboardingStatus={{
        hasLogoOrColor: Boolean(branding.logoUrl || branding.primaryColor !== "#2563eb"),
        hasBankDetails: Boolean(branding.bankBsb && branding.bankAccountNumber),
        hasVehicles: vehicles.length > 0,
        hasTeam: members.length > 1,
      }}
    />
  );
}
