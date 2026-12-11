import React from "react";
import { StockAgeingDashboard } from "@/components/admin/StockAgeingDashboard";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantAgeingData } from "@/lib/supabase/queries";
import { getEffectiveBranchScope } from "@/lib/branches/scope";

export const dynamic = "force-dynamic";

export default async function AdminStockAgeingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles, privateCostMap }, branchScope] = await Promise.all([
    fetchTenantAgeingData(ctx.dealershipId),
    getEffectiveBranchScope({
      userId: ctx.userId,
      dealershipId: ctx.dealershipId,
      role: ctx.role,
    }),
  ]);

  const scopedVehicles = branchScope.activeBranch
    ? vehicles.filter((v) => v.branch_id === branchScope.activeBranch!.id)
    : branchScope.canViewAllBranches
      ? vehicles
      : vehicles.filter((v) => branchScope.allowedBranchIds.includes(v.branch_id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">
          Stock Ageing &amp; Yard Velocity
          {branchScope.activeBranch ? ` — ${branchScope.activeBranch.name}` : ""}
        </h1>
        <p className="text-sm text-slate-500">
          Track days-in-yard turn velocity, floorplan holding costs, and capital locked across active stock.
        </p>
      </div>

      <StockAgeingDashboard
        vehicles={scopedVehicles}
        privateCostMap={privateCostMap}
      />
    </div>
  );
}
