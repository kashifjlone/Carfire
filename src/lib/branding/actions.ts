"use server";

import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import { requestCache } from "@/lib/perf/request-cache";
import { extractWildcardSubdomain, normalizeHost } from "@/lib/domains/resolver";
import {
  getDefaultStorefrontBranding,
  mergeBrandingWithDefaults,
  StorefrontBrandingSchema,
  type StorefrontBranding,
} from "./schema";
import { canUseAdvancedBranding, sanitizeBrandingForPlan } from "./plan-gate";

const getStorefrontBrandingCached = requestCache(
  async (dealershipId: string): Promise<StorefrontBranding> => {
    const admin = createServiceRoleClient();
    if (!admin || process.env.NODE_ENV === "test") {
      return getDefaultStorefrontBranding(dealershipId);
    }

    try {
      const { data: dealer } = await admin
        .from("dealerships")
        .select("feature_flags")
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
);

export async function getStorefrontBrandingAction(dealershipId: string): Promise<StorefrontBranding> {
  return getStorefrontBrandingCached(dealershipId);
}

const fetchStorefrontBrandingByHostCached = requestCache(
  async (host: string): Promise<StorefrontBranding> => {
    const defaultDealerId = "11111111-1111-1111-1111-111111111111";
    const admin = createServiceRoleClient();
    if (!admin || process.env.NODE_ENV === "test") {
      return getDefaultStorefrontBranding(defaultDealerId);
    }

    try {
      const cleanHost = normalizeHost(host);
      const { data: domainRow } = await admin
        .from("dealership_domains")
        .select("dealership_id")
        .eq("hostname", cleanHost)
        .eq("status", "active")
        .maybeSingle();

      let dealershipId = domainRow?.dealership_id;
      if (!dealershipId) {
        const wildcardSlug = extractWildcardSubdomain(host);
        if (wildcardSlug) {
          const { data: slugDealer } = await admin
            .from("dealerships")
            .select("id")
            .eq("slug", wildcardSlug)
            .maybeSingle();
          dealershipId = slugDealer?.id;
        }
      }

      return getStorefrontBrandingAction(dealershipId || defaultDealerId);
    } catch {
      return getDefaultStorefrontBranding(defaultDealerId);
    }
  }
);

export async function fetchStorefrontBrandingByHost(host: string): Promise<StorefrontBranding> {
  return fetchStorefrontBrandingByHostCached(host);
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
    const planTier = (dealer as Record<string, unknown> | null)?.plan_id as string | null;
    const advancedAllowed = canUseAdvancedBranding({ planTier, featureFlags: currentFlags });
    const safeData = sanitizeBrandingForPlan(data, advancedAllowed);

    const nextFlags = {
      ...currentFlags,
      branding: {
        primaryColor: safeData.primaryColor,
        accentColor: safeData.accentColor,
        heroHeadline: safeData.heroHeadline,
        heroSubheadline: safeData.heroSubheadline,
        openingHours: safeData.openingHours,
        aboutText: safeData.aboutText,
        logoUrl: safeData.logoUrl,
        legalEntityName: safeData.legalEntityName,
        abn: safeData.abn,
        dealerLicenceNumber: safeData.dealerLicenceNumber,
        invoiceHeaderUrl: safeData.invoiceHeaderUrl,
        invoiceFooterNote: safeData.invoiceFooterNote,
        watermarkText: safeData.watermarkText,
        bankName: safeData.bankName,
        bankAccountName: safeData.bankAccountName,
        bankBsb: safeData.bankBsb,
        bankAccountNumber: safeData.bankAccountNumber,
        payId: safeData.payId,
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
        actor_id: rbac.context.isAuthenticated ? rbac.context.userId : null,
        action: "storefront_branding_updated",
        resource_type: "dealerships",
        resource_id: data.dealershipId,
        metadata: { actor_role: rbac.context.role, ...nextFlags.branding },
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
