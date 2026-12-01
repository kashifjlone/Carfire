import { describe, expect, it } from "vitest";
import {
  buildStockAgeingReport,
  calculateDaysInYard,
  classifyAgeingBucket,
  estimateDailyHoldingCostCents,
} from "@/lib/reports/ageing";
import type { Vehicle } from "@/lib/types/inventory";

function makeVehicle(overrides: Partial<Vehicle>): Vehicle {
  return {
    id: "v-test",
    dealership_id: "d-1",
    branch_id: "b-1",
    vin: "6T1AA11A11A111111",
    stock_number: "S-100",
    make: "Toyota",
    model: "Corolla",
    year: 2021,
    body_type: "hatch",
    transmission: "automatic",
    fuel_type: "petrol",
    odometer_km: 40000,
    total_price_cents: 2500000,
    publication_status: "published",
    availability: "in_stock",
    slug: "2021-toyota-corolla-s100",
    features: [],
    imperfections: [],
    ppsr_status: "clear",
    statutory_warranty_class: "nsw_standard",
    niche_attributes: {},
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...overrides,
  };
}

describe("Stock Ageing & Velocity Report (RPT-01)", () => {
  const refDate = new Date("2026-12-01T00:00:00Z");

  it("calculates days in yard and clamps negative/invalid dates to 0", () => {
    expect(calculateDaysInYard("2026-11-01T00:00:00Z", refDate)).toBe(30);
    expect(calculateDaysInYard("2026-12-10T00:00:00Z", refDate)).toBe(0);
    expect(calculateDaysInYard("invalid-date", refDate)).toBe(0);
  });

  it("classifies days into standard Australian yard ageing buckets", () => {
    expect(classifyAgeingBucket(0)).toBe("fresh");
    expect(classifyAgeingBucket(30)).toBe("fresh");
    expect(classifyAgeingBucket(31)).toBe("watch");
    expect(classifyAgeingBucket(45)).toBe("watch");
    expect(classifyAgeingBucket(46)).toBe("aged");
    expect(classifyAgeingBucket(60)).toBe("aged");
    expect(classifyAgeingBucket(61)).toBe("critical");
  });

  it("estimates daily floorplan + lot holding cost", () => {
    // 8.5% p.a. on $30,000 (3,000,000 cents) = 699 cents/day + 650 overhead = 1349 cents/day
    expect(estimateDailyHoldingCostCents(3000000)).toBe(1349);
  });

  it("builds sorted ageing report excluding sold/archived stock and using private costs", () => {
    const vehicles: Vehicle[] = [
      makeVehicle({ id: "v-fresh", stock_number: "S-1", created_at: "2026-11-21T00:00:00Z" }), // 10 days
      makeVehicle({ id: "v-crit", stock_number: "S-2", created_at: "2026-09-25T00:00:00Z" }), // 67 days
      makeVehicle({
        id: "v-sold",
        stock_number: "S-3",
        availability: "sold",
        created_at: "2026-08-01T00:00:00Z",
      }),
      makeVehicle({
        id: "v-arch",
        stock_number: "S-4",
        publication_status: "archived",
        created_at: "2026-08-01T00:00:00Z",
      }),
    ];

    const report = buildStockAgeingReport(vehicles, { "v-crit": 2000000 }, refDate);

    expect(report.summary.totalActiveVehicles).toBe(2);
    expect(report.items[0].vehicle.id).toBe("v-crit");
    expect(report.items[0].daysInYard).toBe(67);
    expect(report.items[0].bucket).toBe("critical");
    expect(report.items[0].capitalLockedCents).toBe(2000000);
    expect(report.items[0].costSource).toBe("private_cost");

    expect(report.items[1].vehicle.id).toBe("v-fresh");
    expect(report.items[1].costSource).toBe("estimated_wholesale");
    expect(report.summary.criticalOver60Count).toBe(1);
    expect(report.summary.agedOver30Count).toBe(1);
    expect(report.summary.averageDaysInYard).toBe(39);
  });
});
