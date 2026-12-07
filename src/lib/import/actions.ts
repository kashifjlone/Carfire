"use server";

import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import { generateVehicleSlug } from "@/lib/validations/vehicle";
import { assertCanPublishVehicles } from "@/lib/billing/entitlements";
import { rehostExternalPhoto } from "./photo-worker";
import type { ParsedCsvRow } from "./csv-parser";

export interface CsvCommitResult {
  success: boolean;
  importedCount: number;
  persistedToDb: boolean;
  error?: string;
}

/**
 * Commits validated CSV import rows into Supabase `public.vehicles`
 * scoped strictly to the authenticated dealership & branch.
 */
export async function commitCsvImportAction(params: {
  dealershipId: string;
  branchId: string;
  rows: ParsedCsvRow[];
}): Promise<CsvCommitResult> {
  if (!params.rows || params.rows.length === 0) {
    return {
      success: false,
      importedCount: 0,
      persistedToDb: false,
      error: "No valid vehicles to import.",
    };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return {
      success: false,
      importedCount: 0,
      persistedToDb: false,
      error: rbac.error || "Forbidden",
    };
  }

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return {
      success: true,
      importedCount: params.rows.length,
      persistedToDb: false,
    };
  }

  const quota = await assertCanPublishVehicles({
    dealershipId: params.dealershipId,
    incomingAdditionalPublished: params.rows.length,
  });
  if (!quota.allowed) {
    return {
      success: false,
      importedCount: 0,
      persistedToDb: false,
      error: quota.error || "Published vehicle plan limit reached.",
    };
  }

  const records = params.rows.map((r) => ({
    dealership_id: params.dealershipId,
    branch_id: params.branchId,
    vin: r.vin,
    stock_number: r.stockNumber,
    make: r.make,
    model: r.model,
    year: r.year,
    variant: r.variant || null,
    body_type: r.bodyType,
    transmission: r.transmission,
    fuel_type: r.fuelType,
    odometer_km: r.odometerKm,
    total_price_cents: r.totalPriceCents,
    egc_price_cents: r.egcPriceCents || null,
    publication_status: "published" as const,
    availability: "in_stock" as const,
    slug: generateVehicleSlug({
      year: r.year,
      make: r.make,
      model: r.model,
      variant: r.variant,
      stockNumber: r.stockNumber,
    }),
    public_description: r.publicDescription || null,
    published_at: new Date().toISOString(),
  }));

  try {
    const { data: upsertedVehicles, error } = await admin
      .from("vehicles")
      .upsert(records, { onConflict: "dealership_id,vin" })
      .select("id, vin");

    if (error) {
      return {
        success: false,
        importedCount: 0,
        persistedToDb: false,
        error: error.message,
      };
    }

    // Re-host external CSV photoUrls to R2 (SSRF-safe) when R2 credentials are configured
    const hasR2 =
      Boolean(process.env.R2_ACCESS_KEY_ID) &&
      !String(process.env.R2_ACCESS_KEY_ID).includes("mock") &&
      Boolean(upsertedVehicles?.length);

    if (hasR2 && upsertedVehicles) {
      const vinToId = new Map<string, string>(
        upsertedVehicles.map((v: { id: string; vin: string }) => [v.vin, v.id])
      );

      for (const row of params.rows) {
        const vehicleId = vinToId.get(row.vin);
        if (!vehicleId || !row.photoUrls || row.photoUrls.length === 0) continue;

        const targetUrls = row.photoUrls.slice(0, 6);
        const rehosted = await Promise.all(
          targetUrls.map((sourceUrl) =>
            rehostExternalPhoto({
              dealershipId: params.dealershipId,
              vehicleId,
              sourceUrl,
            })
          )
        );

        const mediaRows = rehosted
          .filter((r) => r.success && r.storageKey)
          .map((r, idx) => ({
            dealership_id: params.dealershipId,
            vehicle_id: vehicleId,
            storage_key: r.storageKey!,
            sort_order: idx,
            is_public: true,
          }));

        if (mediaRows.length > 0) {
          await admin.from("vehicle_media").insert(mediaRows);
        }
      }
    }

    try {
      revalidatePath("/admin/inventory");
      revalidatePath("/storefront");
    } catch {
      // Non-blocking outside request context
    }

    return {
      success: true,
      importedCount: records.length,
      persistedToDb: true,
    };
  } catch (err: unknown) {
    return {
      success: false,
      importedCount: 0,
      persistedToDb: false,
      error: err instanceof Error ? err.message : "CSV commit failed",
    };
  }
}
