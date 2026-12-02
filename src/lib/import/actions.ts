"use server";

import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import { generateVehicleSlug } from "@/lib/validations/vehicle";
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
    const { error } = await admin
      .from("vehicles")
      .upsert(records, { onConflict: "dealership_id,vin" });

    if (error) {
      return {
        success: false,
        importedCount: 0,
        persistedToDb: false,
        error: error.message,
      };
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
