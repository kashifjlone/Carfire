"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  decryptSocialToken,
  META_PENDING_PAGES_COOKIE,
} from "@/lib/social/token-crypto";
import {
  fetchVehiclePublicPhotoUrls,
  publishVehicleToSocialPlatforms,
  saveMetaSocialConnection,
  setDealershipLeadAdsSubscription,
  setDealershipMessagingSubscription,
  syncMissedMetaLeadAdsForDealership,
  type PlatformPublishOutcome,
  type SocialConnectionSummary,
} from "@/lib/social/service";
import type { ManagedMetaPage } from "@/lib/social/meta-graph";
import type { SocialPlatform, SocialPostType } from "@/lib/social/caption-builder";

export interface SafePendingMetaPage {
  facebookPageId: string;
  facebookPageName: string;
  facebookPagePictureUrl: string | null;
  instagramAccountId: string | null;
  instagramUsername: string | null;
  instagramProfilePictureUrl: string | null;
}

interface DecryptedPendingCookie {
  dealershipId: string;
  exp: number;
  metaUserId?: string | null;
  tokenExpiresAtIso?: string | null;
  pages: ManagedMetaPage[];
}

async function readPendingPagesCookie(
  expectedDealershipId: string
): Promise<DecryptedPendingCookie | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(META_PENDING_PAGES_COOKIE)?.value;
  if (!raw) return null;

  const decrypted = decryptSocialToken(raw);
  if (!decrypted) return null;

  try {
    const parsed = JSON.parse(decrypted) as Partial<DecryptedPendingCookie>;
    if (
      !parsed ||
      parsed.dealershipId !== expectedDealershipId ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now() ||
      !Array.isArray(parsed.pages)
    ) {
      return null;
    }
    return parsed as DecryptedPendingCookie;
  } catch {
    return null;
  }
}

/**
 * Returns safe display metadata (zero access tokens) for Facebook Pages pending
 * selection after a multi-page Meta OAuth login.
 */
export async function getPendingMetaPagesAction(): Promise<SafePendingMetaPage[]> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) return [];

  const pending = await readPendingPagesCookie(ctx.dealershipId);
  if (!pending) return [];

  return pending.pages.map((p) => ({
    facebookPageId: p.facebookPageId,
    facebookPageName: p.facebookPageName,
    facebookPagePictureUrl: p.facebookPagePictureUrl,
    instagramAccountId: p.instagramAccountId,
    instagramUsername: p.instagramUsername,
    instagramProfilePictureUrl: p.instagramProfilePictureUrl,
  }));
}

/**
 * Finalizes connecting the chosen Facebook Page (and linked Instagram Business account)
 * for the authenticated dealership.
 */
export async function selectPendingMetaPageAction(
  facebookPageId: string
): Promise<{ success: boolean; connection?: SocialConnectionSummary; error?: string }> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return { success: false, error: "Not permitted in read-only or unauthenticated mode." };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], ctx.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Only Owners, Admins, or Managers can connect social pages." };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return { success: false, error: access.reason || "Meta Social Suite is not enabled on your plan." };
  }

  const pending = await readPendingPagesCookie(ctx.dealershipId);
  if (!pending) {
    return {
      success: false,
      error: "Page selection session expired. Please click 'Connect Facebook & Instagram' again.",
    };
  }

  const chosen = pending.pages.find((p) => p.facebookPageId === facebookPageId);
  if (!chosen) {
    return { success: false, error: "Selected Facebook Page was not found in your authorized list." };
  }

  const saved = await saveMetaSocialConnection({
    dealershipId: ctx.dealershipId,
    userId: ctx.userId,
    metaUserId: pending.metaUserId ?? null,
    page: chosen,
    tokenExpiresAtIso: pending.tokenExpiresAtIso,
  });

  const cookieStore = await cookies();
  cookieStore.delete(META_PENDING_PAGES_COOKIE);

  if (saved.success) {
    revalidatePath("/admin/marketing/social");
  }
  return saved;
}

const UpdateSocialSettingsSchema = z.object({
  autoPostOnPublish: z.boolean(),
  autoPostTargets: z.array(z.enum(["facebook", "instagram"])).min(1).max(2),
  defaultHashtags: z.string().trim().max(300),
});

export async function updateSocialAutoPostSettingsAction(rawInput: {
  autoPostOnPublish: boolean;
  autoPostTargets: SocialPlatform[];
  defaultHashtags: string;
}): Promise<{ success: boolean; error?: string }> {
  const parsed = UpdateSocialSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid auto-post settings.",
    };
  }

  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return { success: false, error: "Changes are disabled in Read-Only Support View." };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], ctx.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return { success: false, error: access.reason || "Meta Social Suite is not enabled on your plan." };
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, error: "Database service unavailable." };
  }

  const { error } = await admin
    .from("social_connections")
    .update({
      auto_post_on_publish: parsed.data.autoPostOnPublish,
      auto_post_targets: Array.from(new Set(parsed.data.autoPostTargets)),
      default_hashtags: parsed.data.defaultHashtags,
      updated_at: new Date().toISOString(),
    })
    .eq("dealership_id", ctx.dealershipId)
    .eq("provider", "meta");

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/marketing/social");
  return { success: true };
}

export async function disconnectMetaSocialAction(): Promise<{
  success: boolean;
  error?: string;
}> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return { success: false, error: "Changes are disabled in Read-Only Support View." };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], ctx.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, error: "Database service unavailable." };
  }

  const { error } = await admin
    .from("social_connections")
    .delete()
    .eq("dealership_id", ctx.dealershipId)
    .eq("provider", "meta");

  if (error) {
    return { success: false, error: error.message };
  }

  try {
    await admin.from("audit_logs").insert({
      dealership_id: ctx.dealershipId,
      actor_id: /^[0-9a-f-]{36}$/i.test(ctx.userId) ? ctx.userId : null,
      action: "social_meta_disconnected",
      resource_type: "social_connections",
      metadata: { provider: "meta" },
    });
  } catch {
    // Non-blocking audit log
  }

  revalidatePath("/admin/marketing/social");
  return { success: true };
}

export async function loadVehicleSocialPhotosAction(
  vehicleId: string
): Promise<{ success: boolean; photoUrls: string[]; error?: string }> {
  const ctx = await getAuthenticatedTenantContext();
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], ctx.dealershipId);
  if (!rbac.authorized) {
    return { success: false, photoUrls: [], error: rbac.error || "Unauthorized" };
  }

  const photoUrls = await fetchVehiclePublicPhotoUrls(ctx.dealershipId, vehicleId);
  return { success: true, photoUrls };
}

const PublishSocialPostSchema = z.object({
  vehicleId: z.string().uuid(),
  platforms: z.array(z.enum(["facebook", "instagram"])).min(1).max(2),
  postType: z.enum(["new_arrival", "price_drop", "just_sold", "custom"]).default("new_arrival"),
  caption: z.string().trim().min(5, "Post caption cannot be empty.").max(2200),
  imageUrls: z.array(z.string().url()).max(10).optional(),
});

export async function publishVehicleSocialPostAction(rawInput: {
  vehicleId: string;
  platforms: SocialPlatform[];
  postType: SocialPostType;
  caption: string;
  imageUrls?: string[];
}): Promise<{
  success: boolean;
  outcomes: PlatformPublishOutcome[];
  error?: string;
}> {
  const parsed = PublishSocialPostSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      outcomes: [],
      error: parsed.error.issues[0]?.message || "Invalid post request.",
    };
  }

  const ctx = await getAuthenticatedTenantContext();
  if (ctx.isSupportView) {
    return {
      success: false,
      outcomes: [],
      error: "Publishing to social media is disabled in Read-Only Support View.",
    };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], ctx.dealershipId);
  if (!rbac.authorized) {
    return { success: false, outcomes: [], error: rbac.error || "Forbidden" };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return {
      success: false,
      outcomes: [],
      error: access.reason || "Meta Social Suite is not enabled on your plan.",
    };
  }

  const result = await publishVehicleToSocialPlatforms({
    dealershipId: ctx.dealershipId,
    vehicleId: parsed.data.vehicleId,
    platforms: parsed.data.platforms,
    postType: parsed.data.postType,
    caption: parsed.data.caption,
    imageUrls: parsed.data.imageUrls,
    triggeredBy: "manual",
    actorUserId: ctx.userId,
  });

  revalidatePath("/admin/marketing/social");
  return result;
}

export async function toggleMetaLeadAdsSyncAction(enabled: boolean): Promise<{
  success: boolean;
  error?: string;
  needsPermissionUpgrade?: boolean;
}> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return {
      success: false,
      error: "Changes are disabled in Read-Only Support View.",
    };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], ctx.dealershipId);
  if (!rbac.authorized) {
    return {
      success: false,
      error: rbac.error || "Only Owners, Admins, or Managers can manage Lead Ads Sync.",
    };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return { success: false, error: access.reason || "Meta Social Suite is not enabled on your plan." };
  }

  const res = await setDealershipLeadAdsSubscription({
    dealershipId: ctx.dealershipId,
    enabled: Boolean(enabled),
    actorUserId: ctx.userId,
  });

  if (res.success) {
    revalidatePath("/admin/marketing/social");
  }
  return res;
}

export async function syncRecentMetaLeadAdsAction(): Promise<{
  success: boolean;
  formsChecked: number;
  ingested: number;
  duplicates: number;
  failed: number;
  error?: string;
  needsPermissionUpgrade?: boolean;
}> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return {
      success: false,
      formsChecked: 0,
      ingested: 0,
      duplicates: 0,
      failed: 0,
      error: "Syncing Lead Ads is disabled in Read-Only Support View.",
    };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], ctx.dealershipId);
  if (!rbac.authorized) {
    return {
      success: false,
      formsChecked: 0,
      ingested: 0,
      duplicates: 0,
      failed: 0,
      error: rbac.error || "Forbidden",
    };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return {
      success: false,
      formsChecked: 0,
      ingested: 0,
      duplicates: 0,
      failed: 0,
      error: access.reason || "Meta Social Suite is not enabled on your plan.",
    };
  }

  const res = await syncMissedMetaLeadAdsForDealership({
    dealershipId: ctx.dealershipId,
  });

  if (res.ingested > 0) {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/marketing/social");
  }
  return res;
}

export async function toggleMetaMessagingSyncAction(enabled: boolean): Promise<{
  success: boolean;
  error?: string;
  needsPermissionUpgrade?: boolean;
}> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return {
      success: false,
      error: "Changes are disabled in Read-Only Support View.",
    };
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], ctx.dealershipId);
  if (!rbac.authorized) {
    return {
      success: false,
      error: rbac.error || "Only Owners, Admins, or Managers can manage Messenger & IG DMs.",
    };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return { success: false, error: access.reason || "Meta Social Suite is not enabled on your plan." };
  }

  const res = await setDealershipMessagingSubscription({
    dealershipId: ctx.dealershipId,
    enabled: Boolean(enabled),
    actorUserId: ctx.userId,
  });

  if (res.success) {
    revalidatePath("/admin/marketing/social");
  }
  return res;
}
