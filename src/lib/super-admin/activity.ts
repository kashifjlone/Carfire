import type { SuperAdminDealershipRow } from "@/lib/super-admin/actions";

export type TenantHealthStatus = "active" | "cooling" | "churn_risk" | "unused";

export interface TenantActivitySummary {
  activeOrRecentCount: number;
  coolingCount: number;
  churnRiskCount: number;
  neverUsedCount: number;
  byDealershipId: Record<string, TenantHealthStatus>;
}

export function computeTenantActivitySummary(
  dealerships: SuperAdminDealershipRow[],
  now: Date = new Date()
): TenantActivitySummary {
  let activeOrRecentCount = 0;
  let coolingCount = 0;
  let churnRiskCount = 0;
  let neverUsedCount = 0;
  const byDealershipId: Record<string, TenantHealthStatus> = {};

  for (const d of dealerships) {
    if (d.vehicleCount === 0 && d.leadCount === 0) {
      neverUsedCount += 1;
      byDealershipId[d.id] = "unused";
      continue;
    }

    const refDate = d.trialEndsAt
      ? new Date(new Date(d.trialEndsAt).getTime() - 14 * 86400_000)
      : new Date(d.createdAt);
    const ageDays = Math.max(0, Math.floor((now.getTime() - refDate.getTime()) / 86400_000));

    if (d.subscriptionStatus === "past_due" || d.subscriptionStatus === "canceled") {
      churnRiskCount += 1;
      byDealershipId[d.id] = "churn_risk";
    } else if (d.subscriptionStatus === "trialing" && ageDays >= 7 && d.vehicleCount <= 2) {
      churnRiskCount += 1;
      byDealershipId[d.id] = "churn_risk";
    } else if (ageDays >= 3 && d.leadCount === 0) {
      coolingCount += 1;
      byDealershipId[d.id] = "cooling";
    } else {
      activeOrRecentCount += 1;
      byDealershipId[d.id] = "active";
    }
  }

  return {
    activeOrRecentCount,
    coolingCount,
    churnRiskCount,
    neverUsedCount,
    byDealershipId,
  };
}
