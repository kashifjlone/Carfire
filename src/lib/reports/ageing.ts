import type { Vehicle } from "@/lib/types/inventory";

export type AgeingBucket = "fresh" | "watch" | "aged" | "critical";

export interface StockAgeingItem {
  vehicle: Vehicle;
  daysInYard: number;
  bucket: AgeingBucket;
  bucketLabel: string;
  capitalLockedCents: number;
  costSource: "private_cost" | "estimated_wholesale";
  dailyHoldingCostCents: number;
  accruedHoldingCostCents: number;
  recommendedAction: string;
}

export interface AgeingBucketStat {
  bucket: AgeingBucket;
  label: string;
  count: number;
  percentage: number;
  capitalLockedCents: number;
}

export interface StockAgeingReport {
  items: StockAgeingItem[];
  summary: {
    totalActiveVehicles: number;
    averageDaysInYard: number;
    totalRetailValueCents: number;
    totalCapitalLockedCents: number;
    totalAccruedHoldingCostCents: number;
    agedOver30Count: number;
    agedOver45Count: number;
    criticalOver60Count: number;
    bucketDistribution: AgeingBucketStat[];
  };
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_ANNUAL_FLOORPLAN_RATE = 0.085; // 8.5% p.a. typical Australian dealer floorplan finance
const DAILY_LOT_OVERHEAD_CENTS = 650; // A$6.50/day cleaning, insurance, bay overhead

/**
 * Calculates whole days a vehicle has been in yard, clamped to >= 0.
 */
export function calculateDaysInYard(createdAt: string | Date, referenceDate: Date = new Date()): number {
  const start = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const diffMs = referenceDate.getTime() - start.getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 0;
  return Math.floor(diffMs / MS_PER_DAY);
}

/**
 * Classifies days-in-yard into standard Australian dealership turn buckets:
 * - 0–30 days: fresh
 * - 31–45 days: watch
 * - 46–60 days: aged
 * - 61+ days: critical
 */
export function classifyAgeingBucket(daysInYard: number): AgeingBucket {
  if (daysInYard <= 30) return "fresh";
  if (daysInYard <= 45) return "watch";
  if (daysInYard <= 60) return "aged";
  return "critical";
}

export function getAgeingBucketLabel(bucket: AgeingBucket): string {
  switch (bucket) {
    case "fresh":
      return "0–30 Days (Fresh)";
    case "watch":
      return "31–45 Days (Watch)";
    case "aged":
      return "46–60 Days (Aged)";
    case "critical":
      return "61+ Days (Critical)";
  }
}

function getRecommendedAction(bucket: AgeingBucket, publicationStatus: string): string {
  if (publicationStatus === "draft") {
    return "Finish recon & publish online immediately";
  }
  switch (bucket) {
    case "fresh":
      return "On track — monitor enquiries";
    case "watch":
      return "Refresh photos & boost on Facebook AIA";
    case "aged":
      return "Review market pricing (consider 3% drop)";
    case "critical":
      return "Urgent price cut (5%+) or wholesale exit";
  }
}

/**
 * Estimates daily holding cost in cents (floorplan interest + lot overhead).
 */
export function estimateDailyHoldingCostCents(
  capitalCents: number,
  annualFloorplanRate: number = DEFAULT_ANNUAL_FLOORPLAN_RATE
): number {
  if (capitalCents <= 0) return DAILY_LOT_OVERHEAD_CENTS;
  const dailyInterestCents = Math.round((capitalCents * annualFloorplanRate) / 365);
  return dailyInterestCents + DAILY_LOT_OVERHEAD_CENTS;
}

/**
 * Builds the complete Stock Ageing & Velocity report for active (non-sold, non-archived) stock.
 * Accepts an optional private cost map (from `vehicle_private`) restricted to Owner/Admin/Manager.
 */
export function buildStockAgeingReport(
  vehicles: Vehicle[],
  privateCostCentsMap: Record<string, number> = {},
  referenceDate: Date = new Date()
): StockAgeingReport {
  const activeVehicles = vehicles.filter(
    (v) => v.availability !== "sold" && v.publication_status !== "archived"
  );

  const items: StockAgeingItem[] = activeVehicles
    .map((vehicle) => {
      const daysInYard = calculateDaysInYard(vehicle.created_at, referenceDate);
      const bucket = classifyAgeingBucket(daysInYard);
      const privateCost = privateCostCentsMap[vehicle.id];
      const hasPrivateCost = typeof privateCost === "number" && privateCost > 0;
      const capitalLockedCents = hasPrivateCost
        ? privateCost
        : Math.round(vehicle.total_price_cents * 0.82);

      const dailyHoldingCostCents = estimateDailyHoldingCostCents(capitalLockedCents);
      const accruedHoldingCostCents = dailyHoldingCostCents * daysInYard;

      return {
        vehicle,
        daysInYard,
        bucket,
        bucketLabel: getAgeingBucketLabel(bucket),
        capitalLockedCents,
        costSource: hasPrivateCost ? ("private_cost" as const) : ("estimated_wholesale" as const),
        dailyHoldingCostCents,
        accruedHoldingCostCents,
        recommendedAction: getRecommendedAction(bucket, vehicle.publication_status),
      };
    })
    .sort((a, b) => b.daysInYard - a.daysInYard);

  const totalActiveVehicles = items.length;
  const totalDays = items.reduce((sum, item) => sum + item.daysInYard, 0);
  const averageDaysInYard = totalActiveVehicles > 0 ? Math.round(totalDays / totalActiveVehicles) : 0;
  const totalRetailValueCents = items.reduce((sum, item) => sum + item.vehicle.total_price_cents, 0);
  const totalCapitalLockedCents = items.reduce((sum, item) => sum + item.capitalLockedCents, 0);
  const totalAccruedHoldingCostCents = items.reduce((sum, item) => sum + item.accruedHoldingCostCents, 0);

  const agedOver30Count = items.filter((i) => i.daysInYard > 30).length;
  const agedOver45Count = items.filter((i) => i.daysInYard > 45).length;
  const criticalOver60Count = items.filter((i) => i.daysInYard > 60).length;

  const bucketsOrder: AgeingBucket[] = ["fresh", "watch", "aged", "critical"];
  const bucketDistribution: AgeingBucketStat[] = bucketsOrder.map((bucket) => {
    const matching = items.filter((i) => i.bucket === bucket);
    const count = matching.length;
    return {
      bucket,
      label: getAgeingBucketLabel(bucket),
      count,
      percentage: totalActiveVehicles > 0 ? Math.round((count / totalActiveVehicles) * 100) : 0,
      capitalLockedCents: matching.reduce((sum, i) => sum + i.capitalLockedCents, 0),
    };
  });

  return {
    items,
    summary: {
      totalActiveVehicles,
      averageDaysInYard,
      totalRetailValueCents,
      totalCapitalLockedCents,
      totalAccruedHoldingCostCents,
      agedOver30Count,
      agedOver45Count,
      criticalOver60Count,
      bucketDistribution,
    },
  };
}
