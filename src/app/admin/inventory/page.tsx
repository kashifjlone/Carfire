import React from "react";
import { InventoryPageClient } from "@/components/admin/InventoryPageClient";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles, source }, branding] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
  ]);

  let dealerPhone: string | undefined;
  let dealerAddress: string | undefined;

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const [{ data: dealer }, { data: branch }] = await Promise.all([
        admin.from("dealerships").select("phone").eq("id", ctx.dealershipId).maybeSingle(),
        admin
          .from("branches")
          .select("address, suburb, state, postcode")
          .eq("id", ctx.branchId)
          .maybeSingle(),
      ]);
      if (dealer?.phone) dealerPhone = String(dealer.phone);
      if (branch?.address) {
        dealerAddress = [branch.address, branch.suburb, branch.state, branch.postcode]
          .filter(Boolean)
          .join(", ");
      }
    } catch {
      // Fallback to default in WindowCardModal
    }
  }

  return (
    <InventoryPageClient
      initialVehicles={vehicles}
      dealershipId={ctx.dealershipId}
      branchId={ctx.branchId}
      dataSource={source}
      branding={branding}
      dealershipName={ctx.dealershipName}
      dealerPhone={dealerPhone}
      dealerAddress={dealerAddress}
    />
  );
}
