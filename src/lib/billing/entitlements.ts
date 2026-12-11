import { SAAS_PLANS } from "./stripe";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export type PlanId = "plan_starter" | "plan_growth" | "plan_scale";

export type FeatureKey =
  | "facebook_aia"
  | "portal_syndication"
  | "two_way_sms"
  | "custom_branding"
  | "multi_branch";

export interface DealershipEntitlements {
  dealershipId: string;
  planId: PlanId;
  planName: string;
  subscriptionStatus: string;
  trialEndsAt: string | null;
  maxVehicles: number;
  maxBranches: number;
  publishedVehiclesCount: number;
  features: Record<FeatureKey, boolean>;
}

const PLAN_FEATURE_DEFAULTS: Record<PlanId, Record<FeatureKey, boolean>> = {
  plan_starter: {
    facebook_aia: false,
    portal_syndication: false,
    two_way_sms: false,
    custom_branding: true,
    multi_branch: false,
  },
  plan_growth: {
    facebook_aia: true,
    portal_syndication: true,
    two_way_sms: true,
    custom_branding: true,
    multi_branch: false,
  },
  plan_scale: {
    facebook_aia: true,
    portal_syndication: true,
    two_way_sms: true,
    custom_branding: true,
    multi_branch: true,
  },
};

export function normalizePlanId(raw: unknown): PlanId {
  if (raw === "plan_growth" || raw === "plan_scale" || raw === "plan_starter") {
    return raw;
  }
  return "plan_starter";
}

export function resolvePlanFeatures(
  planId: PlanId,
  overrides?: Record<string, unknown> | null
): Record<FeatureKey, boolean> {
  const base = { ...PLAN_FEATURE_DEFAULTS[planId] };
  if (!overrides) return base;

  for (const key of Object.keys(base) as FeatureKey[]) {
    if (typeof overrides[key] === "boolean") {
      base[key] = overrides[key] as boolean;
    }
  }
  return base;
}

export function evaluateVehiclePublishQuota(params: {
  planId: PlanId;
  currentPublishedCount: number;
  incomingAdditionalPublished: number;
  customMaxVehicles?: number | null;
}): { allowed: boolean; maxVehicles: number; error?: string } {
  const plan = SAAS_PLANS.find((p) => p.id === params.planId) || SAAS_PLANS[0];
  const maxVehicles =
    typeof params.customMaxVehicles === "number" && params.customMaxVehicles > 0
      ? params.customMaxVehicles
      : plan.maxVehicles;

  if (params.incomingAdditionalPublished <= 0) {
    return { allowed: true, maxVehicles };
  }

  if (params.currentPublishedCount + params.incomingAdditionalPublished > maxVehicles) {
    return {
      allowed: false,
      maxVehicles,
      error: `${plan.name} limit reached (${maxVehicles} published vehicles max). Upgrade your plan in Admin → Billing or save as Draft.`,
    };
  }

  return { allowed: true, maxVehicles };
}

export function evaluateBranchQuota(params: {
  planId: PlanId;
  multiBranchEnabled: boolean;
  currentActiveBranchesCount: number;
  customMaxBranches?: number | null;
}): { allowed: boolean; maxBranches: number; error?: string } {
  const plan = SAAS_PLANS.find((p) => p.id === params.planId) || SAAS_PLANS[0];
  const baseLimit =
    typeof params.customMaxBranches === "number" && params.customMaxBranches > 0
      ? params.customMaxBranches
      : plan.maxBranches;

  const maxBranches = params.multiBranchEnabled ? Math.max(1, baseLimit) : 1;

  if (params.currentActiveBranchesCount >= maxBranches) {
    return {
      allowed: false,
      maxBranches,
      error: params.multiBranchEnabled
        ? `Branch limit reached (${maxBranches} branches max on ${plan.name}). Upgrade your plan or contact support for a custom branch limit.`
        : `Multi-branch yards are locked on ${plan.name}. Upgrade to Growth/Scale or enable Multi-Branch in Super Admin.`,
    };
  }

  return { allowed: true, maxBranches };
}

export async function getDealershipEntitlements(dealershipId: string): Promise<DealershipEntitlements> {
  let planId: PlanId = "plan_starter";
  let subscriptionStatus = "trialing";
  let trialEndsAt: string | null = null;
  let overrides: Record<string, unknown> | null = null;
  let customMaxVehicles: number | null = null;
  let customMaxBranches: number | null = null;
  let publishedVehiclesCount = 0;

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const [{ data: dealer }, { count }] = await Promise.all([
        admin.from("dealerships").select("*").eq("id", dealershipId).maybeSingle(),
        admin
          .from("vehicles")
          .select("id", { count: "exact", head: true })
          .eq("dealership_id", dealershipId)
          .eq("publication_status", "published"),
      ]);

      if (dealer) {
        const row = dealer as Record<string, unknown>;
        planId = normalizePlanId(row.plan_id);
        if (typeof row.subscription_status === "string") {
          subscriptionStatus = row.subscription_status;
        }
        if (typeof row.trial_ends_at === "string") {
          trialEndsAt = row.trial_ends_at;
        }
        if (row.feature_flags && typeof row.feature_flags === "object") {
          overrides = row.feature_flags as Record<string, unknown>;
        }
        if (typeof row.custom_max_vehicles === "number") {
          customMaxVehicles = row.custom_max_vehicles;
        }
        if (typeof row.custom_max_branches === "number") {
          customMaxBranches = row.custom_max_branches;
        }
      }
      if (typeof count === "number") {
        publishedVehiclesCount = count;
      }
    } catch {
      // Safe fallback to starter defaults
    }
  }

  const plan = SAAS_PLANS.find((p) => p.id === planId) || SAAS_PLANS[0];
  const features = resolvePlanFeatures(planId, overrides);
  const maxBranches = features.multi_branch
    ? customMaxBranches || plan.maxBranches
    : 1;

  return {
    dealershipId,
    planId,
    planName: plan.name,
    subscriptionStatus,
    trialEndsAt,
    maxVehicles: customMaxVehicles || plan.maxVehicles,
    maxBranches,
    publishedVehiclesCount,
    features,
  };
}

export async function assertCanPublishVehicles(params: {
  dealershipId: string;
  incomingAdditionalPublished: number;
}): Promise<{ allowed: boolean; error?: string }> {
  if (params.incomingAdditionalPublished <= 0 || process.env.NODE_ENV === "test") {
    return { allowed: true };
  }

  const ent = await getDealershipEntitlements(params.dealershipId);
  const check = evaluateVehiclePublishQuota({
    planId: ent.planId,
    currentPublishedCount: ent.publishedVehiclesCount,
    incomingAdditionalPublished: params.incomingAdditionalPublished,
    customMaxVehicles: ent.maxVehicles,
  });

  return { allowed: check.allowed, error: check.error };
}
