import React from "react";
import { StockAgeingDashboard } from "@/components/admin/StockAgeingDashboard";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantAgeingData } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

export default async function AdminStockAgeingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const { vehicles, privateCostMap } = await fetchTenantAgeingData(ctx.dealershipId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Stock Ageing &amp; Yard Velocity</h1>
        <p className="text-sm text-slate-500">
          Track days-in-yard turn velocity, floorplan holding costs, and capital locked across active stock.
        </p>
      </div>

      <StockAgeingDashboard
        vehicles={vehicles}
        privateCostMap={privateCostMap}
      />
    </div>
  );
}
