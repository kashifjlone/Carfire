import React from "react";
import { InventoryPageClient } from "@/components/admin/InventoryPageClient";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantAgeingData, fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getEffectiveBranchScope } from "@/lib/branches/scope";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles, source }, ageingData, branding, branchScope] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    fetchTenantAgeingData(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
    getEffectiveBranchScope({
      userId: ctx.userId,
      dealershipId: ctx.dealershipId,
      role: ctx.role,
    }),
  ]);
  const canViewFinancials = ["owner", "admin", "manager"].includes(ctx.role);

  const matchedBranch = branchScope.activeBranch || branchScope.visibleBranches[0] || null;
  const scopedVehicles = branchScope.activeBranch
    ? vehicles.filter((v) => v.branch_id === branchScope.activeBranch!.id)
    : branchScope.canViewAllBranches
      ? vehicles
      : vehicles.filter((v) => branchScope.allowedBranchIds.includes(v.branch_id));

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
      initialVehicles={scopedVehicles}
      dealershipId={ctx.dealershipId}
      branchId={matchedBranch?.id || ctx.branchId}
      dataSource={source}
      branding={branding}
      dealershipName={ctx.dealershipName}
      dealerPhone={dealerPhone}
      dealerAddress={dealerAddress}
      privateCostMap={canViewFinancials ? ageingData.privateCostMap : {}}
      canViewFinancials={canViewFinancials}
    />
  );
}
