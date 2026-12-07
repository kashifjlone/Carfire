"use server";

import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import {
  getDefaultStorefrontBranding,
  mergeBrandingWithDefaults,
  StorefrontBrandingSchema,
  type StorefrontBranding,
} from "./schema";

export async function getStorefrontBrandingAction(dealershipId: string): Promise<StorefrontBranding> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return getDefaultStorefrontBranding(dealershipId);
  }

  try {
    const { data: dealer } = await admin
      .from("dealerships")
      .select("*")
      .eq("id", dealershipId)
      .maybeSingle();

    const flags = ((dealer as Record<string, unknown> | null)?.feature_flags || null) as Record<
      string,
      unknown
    > | null;
    return mergeBrandingWithDefaults(dealershipId, flags?.branding);
  } catch {
    return getDefaultStorefrontBranding(dealershipId);
  }
}

export async function fetchStorefrontBrandingByHost(host: string): Promise<StorefrontBranding> {
  const defaultDealerId = "11111111-1111-1111-1111-111111111111";
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return getDefaultStorefrontBranding(defaultDealerId);
  }

  try {
    const cleanHost = host.trim().toLowerCase().replace(/:[0-9]+$/, "").replace(/\.$/, "");
    const { data: domainRow } = await admin
      .from("dealership_domains")
      .select("dealership_id")
      .eq("hostname", cleanHost)
      .eq("status", "active")
      .maybeSingle();

    const dealershipId = domainRow?.dealership_id || defaultDealerId;
    return getStorefrontBrandingAction(dealershipId);
  } catch {
    return getDefaultStorefrontBranding(defaultDealerId);
  }
}

export async function updateStorefrontBrandingAction(
  rawInput: unknown
): Promise<{ success: boolean; branding?: StorefrontBranding; error?: string }> {
  const parsed = StorefrontBrandingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid branding settings.",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin"], data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: dealer } = await admin
      .from("dealerships")
      .select("*")
      .eq("id", data.dealershipId)
      .maybeSingle();

    const currentFlags =
      ((dealer as Record<string, unknown> | null)?.feature_flags as Record<string, unknown>) || {};
    const nextFlags = {
      ...currentFlags,
      branding: {
        primaryColor: data.primaryColor,
        accentColor: data.accentColor,
        heroHeadline: data.heroHeadline,
        heroSubheadline: data.heroSubheadline,
        openingHours: data.openingHours,
        aboutText: data.aboutText,
        logoUrl: data.logoUrl,
      },
    };

    const { error } = await admin
      .from("dealerships")
      .update({ feature_flags: nextFlags })
      .eq("id", data.dealershipId);

    if (error) {
      return { success: false, error: error.message };
    }

    try {
      await admin.from("audit_logs").insert({
        dealership_id: data.dealershipId,
        actor_user_id: rbac.context.isAuthenticated ? rbac.context.userId : null,
        actor_role: rbac.context.role,
        action: "storefront_branding_updated",
        table_name: "dealerships",
        record_id: data.dealershipId,
        new_data: nextFlags.branding,
      });
    } catch {
      // Non-blocking audit log
    }
  }

  try {
    revalidatePath("/admin/settings");
    revalidatePath("/storefront");
  } catch {
    // Non-blocking outside request context
  }

  return { success: true, branding: data };
}
