import type { StorefrontBranding } from "./schema";

export function canUseAdvancedBranding(input: {
  planTier?: string | null;
  featureFlags?: Record<string, unknown> | null;
}): boolean {
  const plan = (input.planTier || "starter").toLowerCase();
  if (plan === "growth" || plan === "scale") return true;
  return input.featureFlags?.advanced_branding === true;
}

/**
 * Strips advanced letterhead/watermark fields when a dealership is on Starter
 * without an explicit Super Admin `advanced_branding` grant.
 */
export function sanitizeBrandingForPlan(
  data: StorefrontBranding,
  allowed: boolean
): StorefrontBranding {
  if (allowed) return data;
  return {
    ...data,
    invoiceHeaderUrl: "",
    invoiceFooterNote: "",
    watermarkText: "",
  };
}
