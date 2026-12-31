import React from "react";
import { InventoryPageClient } from "@/components/admin/InventoryPageClient";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import {
  fetchTenantAgeingData,
  fetchTenantLeads,
  fetchTenantTeamMembers,
  fetchTenantVehicles,
} from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getEffectiveBranchScope } from "@/lib/branches/scope";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles, source }, ageingData, { leads }, teamMembers, branding, branchScope, metaSocialAccess] =
    await Promise.all([
      fetchTenantVehicles(ctx.dealershipId),
      fetchTenantAgeingData(ctx.dealershipId),
      fetchTenantLeads(ctx.dealershipId, null, { limit: 500 }),
      fetchTenantTeamMembers(ctx.dealershipId),
      getStorefrontBrandingAction(ctx.dealershipId),
      getEffectiveBranchScope({
        userId: ctx.userId,
        dealershipId: ctx.dealershipId,
        role: ctx.role,
      }),
      getMetaSocialSuiteAccess(ctx.dealershipId),
    ]);
  const canViewFinancials = ["owner", "admin", "manager"].includes(ctx.role);

  const matchedBranch = branchScope.activeBranch || branchScope.visibleBranches[0] || null;
  const authorizedVehicles = branchScope.canViewAllBranches
    ? vehicles
    : vehicles.filter((v) => branchScope.allowedBranchIds.includes(v.branch_id));

  const authorizedVehicleIds = new Set(authorizedVehicles.map((v) => v.id));
  const authorizedLeads = branchScope.canViewAllBranches
    ? leads
    : leads.filter(
        (l) =>
          (l.vehicleId && authorizedVehicleIds.has(l.vehicleId)) ||
          (l.vehicleBranchId && branchScope.allowedBranchIds.includes(l.vehicleBranchId))
      );

  const staffOptions = teamMembers
    .filter((m) => m.status === "active")
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
    }));

  const branchOptions = branchScope.visibleBranches.map((b) => ({
    id: b.id,
    name: b.name,
    suburb: b.suburb || undefined,
    state: b.state || undefined,
  }));

  const initialBranchTab = branchScope.activeBranch
    ? branchScope.activeBranch.id
    : branchScope.canViewAllBranches
      ? "all"
      : branchOptions[0]?.id || "all";

  let dealerPhone: string | undefined = matchedBranch?.phone || undefined;
  const dealerAddress: string | undefined = matchedBranch
    ? [matchedBranch.address, matchedBranch.suburb, matchedBranch.state, matchedBranch.postcode]
        .filter(Boolean)
        .join(", ")
    : undefined;

  const admin = createServiceRoleClient();
  if (!dealerPhone && admin && process.env.NODE_ENV !== "test") {
    try {
      const { data: dealer } = await admin
        .from("dealerships")
        .select("phone")
        .eq("id", ctx.dealershipId)
        .maybeSingle();
      if (dealer?.phone) dealerPhone = String(dealer.phone);
    } catch {
      // Fallback to default in WindowCardModal
    }
  }

  return (
    <InventoryPageClient
      initialVehicles={authorizedVehicles}
      initialLeads={authorizedLeads}
      staffMembers={staffOptions}
      dealershipId={ctx.dealershipId}
      branchId={matchedBranch?.id || ctx.branchId}
      branches={branchOptions}
      canViewAllBranches={branchScope.canViewAllBranches}
      initialBranchTab={initialBranchTab}
      dataSource={source}
      branding={branding}
      dealershipName={ctx.dealershipName}
      dealerPhone={dealerPhone}
      dealerAddress={dealerAddress}
      privateCostMap={canViewFinancials ? ageingData.privateCostMap : {}}
      canViewFinancials={canViewFinancials}
      metaSocialEnabled={metaSocialAccess.enabled}
    />
  );
}
