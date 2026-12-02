import { describe, expect, it } from "vitest";
import { createVehiclePhotoPresignAction } from "@/lib/inventory/actions";
import { commitCsvImportAction } from "@/lib/import/actions";
import {
  fetchTenantAccountingSales,
  fetchTenantAgeingData,
  fetchTenantDealingsRegister,
  fetchTenantTeamMembers,
} from "@/lib/supabase/queries";

describe("Sprint P2: R2 Vehicle Photos, CSV DB Commit & Tenant Queries", () => {
  it("issues tenant-scoped R2 presign URL for valid vehicle photos and rejects invalid types", async () => {
    const ok = await createVehiclePhotoPresignAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      draftVehicleKey: "draft-123",
      contentType: "image/webp",
      sizeBytes: 250000,
    });
    expect(ok.success).toBe(true);
    expect(ok.key).toMatch(/^dealerships\/11111111-1111-1111-1111-111111111111\/vehicles\/draft-123\/.+\.webp$/);

    const bad = await createVehiclePhotoPresignAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      draftVehicleKey: "draft-123",
      contentType: "image/svg+xml",
      sizeBytes: 1024,
    });
    expect(bad.success).toBe(false);
  });

  it("validates and commits parsed CSV rows cleanly", async () => {
    const empty = await commitCsvImportAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      branchId: "22222222-2222-2222-2222-222222222222",
      rows: [],
    });
    expect(empty.success).toBe(false);

    const ok = await commitCsvImportAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      branchId: "22222222-2222-2222-2222-222222222222",
      rows: [
        {
          rowNumber: 1,
          vin: "6T1AA11A11A111111",
          stockNumber: "S-9001",
          make: "Toyota",
          model: "Camry",
          year: 2022,
          bodyType: "sedan",
          transmission: "automatic",
          fuelType: "hybrid",
          odometerKm: 32000,
          totalPriceCents: 3699000,
          photoUrls: [],
        },
      ],
    });
    expect(ok.success).toBe(true);
    expect(ok.importedCount).toBe(1);
  });

  it("returns tenant-scoped ageing, accounting, compliance, and team datasets", async () => {
    const dealerId = "11111111-1111-1111-1111-111111111111";
    const [ageing, sales, dealings, team] = await Promise.all([
      fetchTenantAgeingData(dealerId),
      fetchTenantAccountingSales(dealerId),
      fetchTenantDealingsRegister(dealerId),
      fetchTenantTeamMembers(dealerId),
    ]);

    expect(ageing.vehicles.length).toBeGreaterThanOrEqual(3);
    expect(sales.length).toBeGreaterThan(0);
    expect(dealings.length).toBeGreaterThan(0);
    expect(team.length).toBeGreaterThan(0);
  });
});
