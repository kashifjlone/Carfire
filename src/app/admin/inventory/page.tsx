import React from "react";
import { InventoryPageClient } from "@/components/admin/InventoryPageClient";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const ctx = await getAuthenticatedTenantContext();
  const { vehicles, source } = await fetchTenantVehicles(ctx.dealershipId);

  return (
    <InventoryPageClient
      initialVehicles={vehicles}
      dealershipId={ctx.dealershipId}
      branchId={ctx.branchId}
      dataSource={source}
    />
  );
}
