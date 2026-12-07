"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import { VehicleFormSchema, generateVehicleSlug } from "@/lib/validations/vehicle";
import { buildVehicleMediaKey, createPresignedUploadUrl } from "@/lib/storage/s3";
import type { PublicationStatus, Availability } from "@/lib/types/inventory";

export interface ActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Server Action: Create a new vehicle with segregated private financials
 */
export async function createVehicleAction(rawInput: unknown): Promise<ActionResult<{ id: string; slug: string }>> {
  const parseResult = VehicleFormSchema.safeParse(rawInput);
  if (!parseResult.success) {
    return {
      success: false,
      error: parseResult.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
    };
  }

  const data = parseResult.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }
  const canWritePrivateFinancials = ["owner", "admin", "manager"].includes(rbac.context.role);

  const slug = generateVehicleSlug({
    year: data.year,
    make: data.make,
    model: data.model,
    variant: data.variant,
    stockNumber: data.stockNumber,
  });

  const supabase = createServiceRoleClient() || (await createClient());

  // 1. Insert vehicle into public.vehicles
  const { data: vehicle, error: vehicleError } = await supabase
    .from("vehicles")
    .insert({
      dealership_id: data.dealershipId,
      branch_id: data.branchId,
      vin: data.vin,
      stock_number: data.stockNumber,
      make: data.make,
      model: data.model,
      year: data.year,
      variant: data.variant,
      body_type: data.bodyType,
      transmission: data.transmission,
      fuel_type: data.fuelType,
      odometer_km: data.odometerKm,
      total_price_cents: data.totalPriceCents,
      egc_price_cents: data.egcPriceCents,
      publication_status: data.publicationStatus,
      availability: data.availability,
      slug,
      features: data.features,
      imperfections: data.imperfections,
      public_description: data.publicDescription,
      statutory_warranty_class: data.statutoryWarrantyClass,
      published_at: data.publicationStatus === "published" ? new Date().toISOString() : null,
    })
    .select("id")
    .single();

  if (vehicleError || !vehicle) {
    return {
      success: false,
      error: vehicleError?.message || "Failed to create vehicle",
    };
  }

  // 2. Insert financial figures into public.vehicle_private (Owner/Admin/Manager only)
  if (
    canWritePrivateFinancials &&
    (data.purchasePriceCents !== undefined ||
      data.reconditioningCostCents !== undefined ||
      data.otherCostsCents !== undefined ||
      data.targetMarginCents !== undefined ||
      data.internalNotes)
  ) {
    const { error: privateError } = await supabase
      .from("vehicle_private")
      .insert({
        vehicle_id: vehicle.id,
        dealership_id: data.dealershipId,
        purchase_price_cents: data.purchasePriceCents,
        reconditioning_cost_cents: data.reconditioningCostCents,
        other_costs_cents: data.otherCostsCents,
        target_margin_cents: data.targetMarginCents,
        internal_notes: data.internalNotes,
      });

    if (privateError) {
      console.error("Failed to insert vehicle_private financials:", privateError);
    }
  }

  // 3. Attach uploaded Cloudflare R2 media keys if present
  const rawObj = rawInput as { mediaKeys?: string[] } | null;
  if (Array.isArray(rawObj?.mediaKeys) && rawObj.mediaKeys.length > 0) {
    const validKeys = rawObj.mediaKeys.filter((k) => typeof k === "string" && k.startsWith("dealerships/"));
    if (validKeys.length > 0) {
      await supabase.from("vehicle_media").insert(
        validKeys.map((storageKey, idx) => ({
          dealership_id: data.dealershipId,
          vehicle_id: vehicle.id,
          storage_key: storageKey,
          sort_order: idx,
          is_public: true,
        }))
      );
    }
  }

  revalidatePath("/admin/inventory");
  revalidatePath("/inventory");
  revalidatePath("/storefront");
  revalidatePath(`/vehicles/${slug}`);

  return {
    success: true,
    data: { id: vehicle.id, slug },
  };
}

/**
 * Issues a short-lived Cloudflare R2 presigned PUT URL for vehicle gallery photos.
 */
export async function createVehiclePhotoPresignAction(params: {
  dealershipId: string;
  draftVehicleKey: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{ success: boolean; uploadUrl?: string; key?: string; isLiveStorage?: boolean; error?: string }> {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(params.contentType)) {
    return { success: false, error: "Only JPEG, PNG, or WebP vehicle photos are permitted." };
  }
  if (params.sizeBytes <= 0 || params.sizeBytes > 15 * 1024 * 1024) {
    return { success: false, error: "Vehicle photo must be under 15MB." };
  }

  const ext = params.contentType === "image/png" ? "png" : params.contentType === "image/jpeg" ? "jpg" : "webp";
  const fileUuid = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const key = buildVehicleMediaKey({
    dealershipId: params.dealershipId,
    vehicleId: params.draftVehicleKey,
    fileUuid,
    extension: ext,
  });

  const { uploadUrl } = await createPresignedUploadUrl({
    key,
    contentType: params.contentType,
    expiresInSeconds: 120,
  });

  const isLiveStorage = Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    !process.env.R2_ACCESS_KEY_ID.includes("mock") &&
    !process.env.R2_ACCOUNT_ID.includes("placeholder")
  );

  // Also ensure admin client reference stays available for future server-side media operations
  void createServiceRoleClient;

  return { success: true, uploadUrl, key, isLiveStorage };
}

/**
 * Server Action: Update vehicle details and private financials
 */
export async function updateVehicleAction(
  vehicleId: string,
  rawInput: unknown
): Promise<ActionResult<{ id: string }>> {
  const parseResult = VehicleFormSchema.safeParse(rawInput);
  if (!parseResult.success) {
    return {
      success: false,
      error: parseResult.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
    };
  }

  const data = parseResult.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }
  const supabase = createServiceRoleClient() || (await createClient());

  const { error: vehicleError } = await supabase
    .from("vehicles")
    .update({
      branch_id: data.branchId,
      vin: data.vin,
      stock_number: data.stockNumber,
      make: data.make,
      model: data.model,
      year: data.year,
      variant: data.variant,
      body_type: data.bodyType,
      transmission: data.transmission,
      fuel_type: data.fuelType,
      odometer_km: data.odometerKm,
      total_price_cents: data.totalPriceCents,
      egc_price_cents: data.egcPriceCents,
      publication_status: data.publicationStatus,
      availability: data.availability,
      features: data.features,
      imperfections: data.imperfections,
      public_description: data.publicDescription,
      statutory_warranty_class: data.statutoryWarrantyClass,
      updated_at: new Date().toISOString(),
    })
    .eq("id", vehicleId)
    .eq("dealership_id", data.dealershipId);

  if (vehicleError) {
    return { success: false, error: vehicleError.message };
  }

  // Update private financials
  const { error: privateError } = await supabase
    .from("vehicle_private")
    .upsert({
      vehicle_id: vehicleId,
      dealership_id: data.dealershipId,
      purchase_price_cents: data.purchasePriceCents,
      reconditioning_cost_cents: data.reconditioningCostCents,
      other_costs_cents: data.otherCostsCents,
      target_margin_cents: data.targetMarginCents,
      internal_notes: data.internalNotes,
      updated_at: new Date().toISOString(),
    });

  if (privateError) {
    console.error("Failed to update vehicle_private financials:", privateError);
  }

  revalidatePath("/inventory");
  return { success: true, data: { id: vehicleId } };
}

/**
 * Server Action: Change publication status (draft/published/archived)
 */
export async function setVehiclePublicationStatusAction({
  dealershipId,
  vehicleId,
  status,
}: {
  dealershipId: string;
  vehicleId: string;
  status: PublicationStatus;
}): Promise<ActionResult> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }
  const supabase = createServiceRoleClient() || (await createClient());

  const { error } = await supabase
    .from("vehicles")
    .update({
      publication_status: status,
      published_at: status === "published" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", vehicleId)
    .eq("dealership_id", dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/inventory");
  return { success: true };
}

/**
 * Server Action: Change vehicle availability (in_stock/under_offer/sold/in_transit)
 */
export async function setVehicleAvailabilityAction({
  dealershipId,
  vehicleId,
  availability,
}: {
  dealershipId: string;
  vehicleId: string;
  availability: Availability;
}): Promise<ActionResult> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }
  const supabase = createServiceRoleClient() || (await createClient());

  const { error } = await supabase
    .from("vehicles")
    .update({
      availability,
      updated_at: new Date().toISOString(),
    })
    .eq("id", vehicleId)
    .eq("dealership_id", dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/inventory");
  return { success: true };
}
