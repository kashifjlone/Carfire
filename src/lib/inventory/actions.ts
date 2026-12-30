"use server";

import { revalidatePath } from "next/cache";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import { VehicleFormSchema, generateVehicleSlug } from "@/lib/validations/vehicle";
import { BUCKET_NAME, buildVehicleMediaKey, createPresignedUploadUrl, s3Client } from "@/lib/storage/s3";
import { assertCanPublishVehicles } from "@/lib/billing/entitlements";
import { getEffectiveBranchScope } from "@/lib/branches/scope";
import { maybeAutoPostPublishedVehicle } from "@/lib/social/service";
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

  if (process.env.NODE_ENV !== "test" && rbac.context.userId !== "demo-owner") {
    const branchScope = await getEffectiveBranchScope({
      userId: rbac.context.userId,
      dealershipId: data.dealershipId,
      role: rbac.context.role,
    });
    if (
      !branchScope.canViewAllBranches &&
      branchScope.allowedBranchIds.length > 0 &&
      !branchScope.allowedBranchIds.includes(data.branchId)
    ) {
      return {
        success: false,
        error: "You do not have permission to add vehicles to this branch.",
      };
    }
  }

  if (data.publicationStatus === "published") {
    const quota = await assertCanPublishVehicles({
      dealershipId: data.dealershipId,
      incomingAdditionalPublished: 1,
    });
    if (!quota.allowed) {
      return { success: false, error: quota.error || "Published vehicle plan limit reached." };
    }
  }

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
      condition: data.condition,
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

  // 4. Optional non-blocking auto-post to connected Facebook Page / Instagram if enabled
  if (data.publicationStatus === "published") {
    void maybeAutoPostPublishedVehicle({
      dealershipId: data.dealershipId,
      vehicleId: vehicle.id,
      actorUserId: rbac.context.userId,
    });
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
 * Server Action: Load existing media and private financials for editing a vehicle
 */
export async function getVehicleEditDetailsAction(params: {
  dealershipId: string;
  vehicleId: string;
}): Promise<
  ActionResult<{
    media: Array<{ id: string; key: string; previewUrl: string }>;
    purchasePriceCents?: number | null;
    reconditioningCostCents?: number | null;
  }>
> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }

  const supabase = createServiceRoleClient() || (await createClient());
  const baseDomain = (
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev"
  ).replace(/\/+$/, "");

  const { data: mediaRows } = await supabase
    .from("vehicle_media")
    .select("id, storage_key, sort_order")
    .eq("dealership_id", params.dealershipId)
    .eq("vehicle_id", params.vehicleId)
    .order("sort_order", { ascending: true });

  const media = (mediaRows || []).map((m: { id: string; storage_key: string }) => ({
    id: String(m.id),
    key: String(m.storage_key),
    previewUrl: String(m.storage_key).startsWith("http")
      ? String(m.storage_key)
      : `${baseDomain}/${m.storage_key}`,
  }));

  let purchasePriceCents: number | null | undefined;
  let reconditioningCostCents: number | null | undefined;

  if (["owner", "admin", "manager"].includes(rbac.context.role)) {
    const { data: priv } = await supabase
      .from("vehicle_private")
      .select("purchase_price_cents, reconditioning_cost_cents")
      .eq("dealership_id", params.dealershipId)
      .eq("vehicle_id", params.vehicleId)
      .maybeSingle();

    purchasePriceCents = priv?.purchase_price_cents ?? null;
    reconditioningCostCents = priv?.reconditioning_cost_cents ?? null;
  }

  return {
    success: true,
    data: { media, purchasePriceCents, reconditioningCostCents },
  };
}

/**
 * Server Action: Update vehicle details, private financials, and gallery media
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
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }
  const canWritePrivateFinancials = ["owner", "admin", "manager"].includes(rbac.context.role);
  const supabase = createServiceRoleClient() || (await createClient());

  const { data: currentRow } = await supabase
    .from("vehicles")
    .select("publication_status, branch_id")
    .eq("id", vehicleId)
    .eq("dealership_id", data.dealershipId)
    .maybeSingle();

  if (process.env.NODE_ENV !== "test" && rbac.context.userId !== "demo-owner") {
    const branchScope = await getEffectiveBranchScope({
      userId: rbac.context.userId,
      dealershipId: data.dealershipId,
      role: rbac.context.role,
    });
    if (!branchScope.canViewAllBranches && branchScope.allowedBranchIds.length > 0) {
      const existingBranchId = currentRow?.branch_id ? String(currentRow.branch_id) : null;
      if (
        (existingBranchId && !branchScope.allowedBranchIds.includes(existingBranchId)) ||
        !branchScope.allowedBranchIds.includes(data.branchId)
      ) {
        return {
          success: false,
          error: "You do not have permission to edit or move vehicles in this branch.",
        };
      }
    }
  }

  if (data.publicationStatus === "published") {
    if (currentRow && currentRow.publication_status !== "published") {
      const quota = await assertCanPublishVehicles({
        dealershipId: data.dealershipId,
        incomingAdditionalPublished: 1,
      });
      if (!quota.allowed) {
        return { success: false, error: quota.error || "Published vehicle plan limit reached." };
      }
    }
  }

  const { data: updatedRow, error: vehicleError } = await supabase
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
      condition: data.condition,
      odometer_km: data.odometerKm,
      total_price_cents: data.totalPriceCents,
      egc_price_cents: data.egcPriceCents,
      publication_status: data.publicationStatus,
      availability: data.availability,
      features: data.features,
      imperfections: data.imperfections,
      public_description: data.publicDescription,
      statutory_warranty_class: data.statutoryWarrantyClass,
      published_at: data.publicationStatus === "published" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", vehicleId)
    .eq("dealership_id", data.dealershipId)
    .select("slug")
    .single();

  if (vehicleError) {
    return { success: false, error: vehicleError.message };
  }

  // Update private financials
  if (canWritePrivateFinancials) {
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
  }

  const rawObj = rawInput as { mediaKeys?: string[]; removedMediaIds?: string[] } | null;

  // Remove deleted media rows (and best-effort delete from R2)
  if (Array.isArray(rawObj?.removedMediaIds) && rawObj.removedMediaIds.length > 0) {
    const { data: toDelete } = await supabase
      .from("vehicle_media")
      .select("id, storage_key")
      .eq("dealership_id", data.dealershipId)
      .eq("vehicle_id", vehicleId)
      .in("id", rawObj.removedMediaIds);

    await supabase
      .from("vehicle_media")
      .delete()
      .eq("dealership_id", data.dealershipId)
      .eq("vehicle_id", vehicleId)
      .in("id", rawObj.removedMediaIds);

    if (toDelete && process.env.R2_ACCESS_KEY_ID && !process.env.R2_ACCESS_KEY_ID.includes("mock")) {
      await Promise.allSettled(
        toDelete.map((m: { storage_key: string }) =>
          s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: m.storage_key }))
        )
      );
    }
  }

  // Attach any newly uploaded Cloudflare R2 media keys
  if (Array.isArray(rawObj?.mediaKeys) && rawObj.mediaKeys.length > 0) {
    const validKeys = rawObj.mediaKeys.filter((k) => typeof k === "string" && k.startsWith("dealerships/"));
    if (validKeys.length > 0) {
      const { data: existingMedia } = await supabase
        .from("vehicle_media")
        .select("sort_order")
        .eq("vehicle_id", vehicleId)
        .order("sort_order", { ascending: false })
        .limit(1);

      const startOrder = (existingMedia?.[0]?.sort_order ?? -1) + 1;
      await supabase.from("vehicle_media").insert(
        validKeys.map((storageKey, idx) => ({
          dealership_id: data.dealershipId,
          vehicle_id: vehicleId,
          storage_key: storageKey,
          sort_order: startOrder + idx,
          is_public: true,
        }))
      );
    }
  }

  // Trigger non-blocking auto-post when transitioning from non-published -> published
  if (
    data.publicationStatus === "published" &&
    currentRow &&
    currentRow.publication_status !== "published"
  ) {
    void maybeAutoPostPublishedVehicle({
      dealershipId: data.dealershipId,
      vehicleId,
      actorUserId: rbac.context.userId,
    });
  }

  revalidatePath("/admin/inventory");
  revalidatePath("/inventory");
  revalidatePath("/storefront");
  if (updatedRow?.slug) {
    revalidatePath(`/vehicles/${updatedRow.slug}`);
  }
  return { success: true, data: { id: vehicleId } };
}

/**
 * Server Action: Soft-delete a vehicle into the Trash Box (preserves photos & audit reason)
 */
export async function deleteVehicleAction(params: {
  dealershipId: string;
  vehicleId: string;
  reason?: string;
}): Promise<ActionResult> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }

  const supabase = createServiceRoleClient() || (await createClient());
  const reason = params.reason?.trim() || "Moved to Trash Box";

  const { error } = await supabase
    .from("vehicles")
    .update({
      publication_status: "archived",
      deleted_at: new Date().toISOString(),
      deleted_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.vehicleId)
    .eq("dealership_id", params.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  try {
    await supabase.from("audit_logs").insert({
      dealership_id: params.dealershipId,
      actor_id: rbac.context?.isAuthenticated ? rbac.context.userId : null,
      action: "vehicle_trashed",
      resource_type: "vehicles",
      resource_id: params.vehicleId,
      metadata: {
        actor_role: rbac.context?.role || "owner",
        reason,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  revalidatePath("/admin");
  revalidatePath("/admin/inventory");
  revalidatePath("/storefront");
  return { success: true };
}

/**
 * Server Action: Restore a soft-deleted vehicle from Trash Box back to Draft inventory
 */
export async function restoreVehicleAction(params: {
  dealershipId: string;
  vehicleId: string;
}): Promise<ActionResult> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }

  const supabase = createServiceRoleClient() || (await createClient());

  const { error } = await supabase
    .from("vehicles")
    .update({
      publication_status: "draft",
      published_at: null,
      deleted_at: null,
      deleted_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.vehicleId)
    .eq("dealership_id", params.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  try {
    await supabase.from("audit_logs").insert({
      dealership_id: params.dealershipId,
      actor_id: rbac.context?.isAuthenticated ? rbac.context.userId : null,
      action: "vehicle_restored",
      resource_type: "vehicles",
      resource_id: params.vehicleId,
      metadata: {
        actor_role: rbac.context?.role || "owner",
      },
    });
  } catch {
    // Non-blocking audit log
  }

  revalidatePath("/admin");
  revalidatePath("/admin/inventory");
  revalidatePath("/storefront");
  return { success: true };
}

/**
 * Server Action: Permanently delete a vehicle from Trash Box and purge its R2 media
 */
export async function permanentlyDeleteVehicleAction(params: {
  dealershipId: string;
  vehicleId: string;
}): Promise<ActionResult> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }

  const supabase = createServiceRoleClient() || (await createClient());
  const { data: mediaRows } = await supabase
    .from("vehicle_media")
    .select("storage_key")
    .eq("dealership_id", params.dealershipId)
    .eq("vehicle_id", params.vehicleId);

  const { error } = await supabase
    .from("vehicles")
    .delete()
    .eq("id", params.vehicleId)
    .eq("dealership_id", params.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  if (mediaRows && process.env.R2_ACCESS_KEY_ID && !process.env.R2_ACCESS_KEY_ID.includes("mock")) {
    await Promise.allSettled(
      mediaRows.map((m: { storage_key: string }) =>
        s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: m.storage_key }))
      )
    );
  }

  try {
    await supabase.from("audit_logs").insert({
      dealership_id: params.dealershipId,
      actor_id: rbac.context?.isAuthenticated ? rbac.context.userId : null,
      action: "vehicle_permanently_deleted",
      resource_type: "vehicles",
      resource_id: params.vehicleId,
      metadata: {
        actor_role: rbac.context?.role || "owner",
      },
    });
  } catch {
    // Non-blocking audit log
  }

  revalidatePath("/admin");
  revalidatePath("/admin/inventory");
  revalidatePath("/storefront");
  return { success: true };
}

/**
 * Server Action: Delete newly uploaded R2 photos if the user removes them or cancels before saving
 */
export async function cleanupUnsavedMediaAction(params: {
  dealershipId: string;
  keys: string[];
}): Promise<ActionResult> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }

  const expectedPrefix = `dealerships/${params.dealershipId}/vehicles/`;
  const candidateKeys = (params.keys || []).filter(
    (k) => typeof k === "string" && k.startsWith(expectedPrefix)
  );
  if (candidateKeys.length === 0) {
    return { success: true };
  }

  const supabase = createServiceRoleClient() || (await createClient());
  const { data: linkedRows } = await supabase
    .from("vehicle_media")
    .select("storage_key")
    .in("storage_key", candidateKeys);

  const linkedSet = new Set((linkedRows || []).map((r: { storage_key: string }) => r.storage_key));
  const unsavedOnly = candidateKeys.filter((k) => !linkedSet.has(k));

  if (
    unsavedOnly.length > 0 &&
    process.env.R2_ACCESS_KEY_ID &&
    !process.env.R2_ACCESS_KEY_ID.includes("mock")
  ) {
    await Promise.allSettled(
      unsavedOnly.map((key) =>
        s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: key }))
      )
    );
  }

  return { success: true };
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

  const wasPreviouslyPublished = Boolean(
    status === "published" &&
      (
        await supabase
          .from("vehicles")
          .select("publication_status")
          .eq("id", vehicleId)
          .eq("dealership_id", dealershipId)
          .maybeSingle()
      ).data?.publication_status === "published"
  );

  if (status === "published" && !wasPreviouslyPublished) {
    const quota = await assertCanPublishVehicles({
      dealershipId,
      incomingAdditionalPublished: 1,
    });
    if (!quota.allowed) {
      return { success: false, error: quota.error || "Published vehicle plan limit reached." };
    }
  }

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

  if (status === "published" && !wasPreviouslyPublished) {
    void maybeAutoPostPublishedVehicle({
      dealershipId,
      vehicleId,
      actorUserId: rbac.context?.userId,
    });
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
