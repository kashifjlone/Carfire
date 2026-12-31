"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  computeNextFeatureFlags,
  normalizePlanId,
  resolvePlanFeatures,
  type FeatureKey,
  type PlanId,
} from "@/lib/billing/entitlements";
import { requirePlatformAdmin, SUPPORT_VIEW_COOKIE } from "./auth";

export interface SuperAdminDealershipRow {
  id: string;
  name: string;
  slug: string;
  abn: string;
  email: string;
  phone: string;
  primaryDomain: string | null;
  planId: PlanId;
  subscriptionStatus: string;
  trialEndsAt: string | null;
  subscriptionEndsAt?: string | null;
  negotiatedFeeCents?: number | null;
  billingCycle?: string;
  customMaxVehicles?: number | null;
  customMaxBranches?: number | null;
  vehicleCount: number;
  publishedCount: number;
  leadCount: number;
  features: Record<FeatureKey, boolean>;
  metaSocialOverride: boolean | null;
  createdAt: string;
}

async function writePlatformAuditLog(params: {
  dealershipId: string;
  actorUserId: string | null;
  action: string;
  payload: Record<string, unknown>;
}) {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return;

  try {
    await admin.from("audit_logs").insert({
      dealership_id: params.dealershipId,
      actor_id: params.actorUserId,
      action: params.action,
      resource_type: "dealerships",
      resource_id: params.dealershipId,
      metadata: { actor_role: "super_admin", ...params.payload },
    });
  } catch {
    // Non-blocking audit log write
  }
}

export async function fetchSuperAdminDealerships(): Promise<SuperAdminDealershipRow[]> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return [
      {
        id: "11111111-1111-1111-1111-111111111111",
        name: "Southern Auto Group",
        slug: "peninsula-motor-group",
        abn: "12345678901",
        email: "dealer@peninsulamotors.com.au",
        phone: "02 9876 5432",
        primaryDomain: "carfire-australia.vercel.app",
        planId: "plan_starter",
        subscriptionStatus: "trialing",
        trialEndsAt: new Date(Date.now() + 14 * 86400_000).toISOString(),
        vehicleCount: 4,
        publishedCount: 3,
        leadCount: 2,
        features: resolvePlanFeatures("plan_starter", null),
        metaSocialOverride: null,
        createdAt: new Date().toISOString(),
      },
    ];
  }

  const [{ data: dealers }, { data: vehicles }, { data: leads }] = await Promise.all([
    admin.from("dealerships").select("*").order("created_at", { ascending: false }),
    admin.from("vehicles").select("dealership_id, publication_status"),
    admin.from("leads").select("dealership_id"),
  ]);

  const vehicleStats = new Map<string, { total: number; published: number }>();
  for (const v of vehicles || []) {
    const cur = vehicleStats.get(v.dealership_id) || { total: 0, published: 0 };
    cur.total += 1;
    if (v.publication_status === "published") cur.published += 1;
    vehicleStats.set(v.dealership_id, cur);
  }

  const leadCounts = new Map<string, number>();
  for (const l of leads || []) {
    leadCounts.set(l.dealership_id, (leadCounts.get(l.dealership_id) || 0) + 1);
  }

  return (dealers || []).map((d: Record<string, unknown>) => {
    const id = String(d.id);
    const planId = normalizePlanId(d.plan_id);
    const overrides = (d.feature_flags as Record<string, unknown>) || null;
    const stats = vehicleStats.get(id) || { total: 0, published: 0 };

    return {
      id,
      name: String(d.name || "Dealership"),
      slug: String(d.slug || ""),
      abn: String(d.abn || ""),
      email: String(d.email || ""),
      phone: String(d.phone || ""),
      primaryDomain: d.primary_domain ? String(d.primary_domain) : null,
      planId,
      subscriptionStatus: String(d.subscription_status || "trialing"),
      trialEndsAt: d.trial_ends_at ? String(d.trial_ends_at) : null,
      subscriptionEndsAt: d.subscription_ends_at ? String(d.subscription_ends_at) : null,
      negotiatedFeeCents:
        typeof d.negotiated_fee_cents === "number" ? d.negotiated_fee_cents : null,
      billingCycle: String(d.billing_cycle || "monthly"),
      customMaxVehicles:
        typeof d.custom_max_vehicles === "number" ? d.custom_max_vehicles : null,
      customMaxBranches:
        typeof d.custom_max_branches === "number" ? d.custom_max_branches : null,
      vehicleCount: stats.total,
      publishedCount: stats.published,
      leadCount: leadCounts.get(id) || 0,
      features: resolvePlanFeatures(planId, overrides),
      metaSocialOverride:
        typeof overrides?.meta_social_suite === "boolean"
          ? overrides.meta_social_suite
          : null,
      createdAt: String(d.created_at || new Date().toISOString()),
    };
  });
}

export async function updateDealershipSubscriptionAction(params: {
  dealershipId: string;
  planId?: PlanId;
  subscriptionStatus?: "trialing" | "active" | "past_due" | "canceled";
  extendTrialDays?: number;
}): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { success: true };
  }

  const updates: Record<string, unknown> = {};
  if (params.planId) updates.plan_id = params.planId;
  if (params.subscriptionStatus) updates.subscription_status = params.subscriptionStatus;
  if (typeof params.extendTrialDays === "number" && params.extendTrialDays > 0) {
    updates.trial_ends_at = new Date(Date.now() + params.extendTrialDays * 86400_000).toISOString();
  }

  const { error } = await admin.from("dealerships").update(updates).eq("id", params.dealershipId);
  if (error) {
    return { success: false, error: error.message };
  }

  await writePlatformAuditLog({
    dealershipId: params.dealershipId,
    actorUserId: auth.userId,
    action: "super_admin_subscription_updated",
    payload: updates,
  });

  revalidatePath("/super-admin");
  revalidatePath("/admin/billing");
  return { success: true };
}

export async function toggleDealershipFeatureAction(params: {
  dealershipId: string;
  featureKey: FeatureKey;
  enabled: boolean | null;
}): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { success: true };
  }

  const { data: dealer } = await admin
    .from("dealerships")
    .select("feature_flags")
    .eq("id", params.dealershipId)
    .maybeSingle();

  const currentFlags =
    ((dealer as Record<string, unknown> | null)?.feature_flags as Record<string, unknown>) || {};
  const previousOverride =
    typeof currentFlags[params.featureKey] === "boolean"
      ? (currentFlags[params.featureKey] as boolean)
      : null;
  const nextFlags = computeNextFeatureFlags(currentFlags, params.featureKey, params.enabled);

  const { error } = await admin
    .from("dealerships")
    .update({ feature_flags: nextFlags })
    .eq("id", params.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  await writePlatformAuditLog({
    dealershipId: params.dealershipId,
    actorUserId: auth.userId,
    action: "super_admin_feature_toggled",
    payload: {
      featureKey: params.featureKey,
      previousOverride,
      enabled: params.enabled,
      mode:
        params.enabled === null
          ? "inherit_plan"
          : params.enabled
          ? "force_on"
          : "force_off",
    },
  });

  revalidatePath("/super-admin");
  if (params.featureKey === "meta_social_suite") {
    revalidatePath("/admin/marketing/social");
    revalidatePath("/admin/inventory");
    revalidatePath("/admin/leads");
  }
  return { success: true };
}

export async function startReadOnlySupportViewAction(params: {
  dealershipId: string;
  dealershipName: string;
}): Promise<{ success: boolean; redirectTo?: string; error?: string }> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const cookieStore = await cookies();
  cookieStore.set(
    SUPPORT_VIEW_COOKIE,
    JSON.stringify({
      dealershipId: params.dealershipId,
      dealershipName: params.dealershipName,
      expiresAt: Date.now() + 15 * 60 * 1000, // 15-minute strict TTL
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 15 * 60,
    }
  );

  await writePlatformAuditLog({
    dealershipId: params.dealershipId,
    actorUserId: auth.userId,
    action: "super_admin_view_as_started",
    payload: { email: auth.email, mode: "read_only_15m" },
  });

  return { success: true, redirectTo: "/admin/inventory" };
}

export async function exitReadOnlySupportViewAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SUPPORT_VIEW_COOKIE);
  redirect("/super-admin");
}
