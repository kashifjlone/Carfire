import React from "react";
import { cookies } from "next/headers";
import { InventoryPageClient } from "@/components/admin/InventoryPageClient";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { ACTIVE_BRANCH_COOKIE } from "@/lib/branches/branch-store";
import { fetchDealershipBranchesAction } from "@/lib/branches/actions";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles, source }, branding, branches, cookieStore] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
    fetchDealershipBranchesAction(ctx.dealershipId),
    cookies(),
  ]);

  const selectedBranchId = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value || "all";
  const matchedBranch =
    selectedBranchId !== "all"
      ? branches.find((b) => b.id === selectedBranchId && b.isActive)
      : branches.find((b) => b.id === ctx.branchId) || branches[0];

  const scopedVehicles =
    selectedBranchId !== "all" && matchedBranch
      ? vehicles.filter((v) => v.branch_id === matchedBranch.id)
      : vehicles;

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
    />
  );
}
