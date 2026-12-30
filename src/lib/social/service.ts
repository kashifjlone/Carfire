import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  buildDealershipVehicleUrl,
  buildVehicleSocialCaption,
  DEFAULT_SOCIAL_HASHTAGS,
  resolvePublicMediaUrl,
  type SocialPlatform,
  type SocialPostType,
} from "@/lib/social/caption-builder";
import {
  decryptSocialToken,
  encryptSocialToken,
} from "@/lib/social/token-crypto";
import {
  publishToFacebookPage,
  publishToInstagramAccount,
  type ManagedMetaPage,
} from "@/lib/social/meta-graph";
import type { Vehicle } from "@/lib/types/inventory";

export interface SocialConnectionSummary {
  id: string;
  dealershipId: string;
  provider: "meta";
  status: "connected" | "expired" | "disconnected";
  facebookPageId: string;
  facebookPageName: string;
  facebookPagePictureUrl: string | null;
  instagramAccountId: string | null;
  instagramUsername: string | null;
  instagramProfilePictureUrl: string | null;
  autoPostOnPublish: boolean;
  autoPostTargets: SocialPlatform[];
  defaultHashtags: string;
  connectedAt: string;
  updatedAt: string;
}

export interface SocialPostLogItem {
  id: string;
  vehicleId: string | null;
  vehicleTitle: string | null;
  platform: SocialPlatform;
  postType: SocialPostType;
  status: "published" | "failed";
  externalPostId: string | null;
  permalinkUrl: string | null;
  caption: string;
  mediaUrls: string[];
  errorMessage: string | null;
  triggeredBy: "manual" | "auto_publish";
  createdAt: string;
}

export interface PlatformPublishOutcome {
  platform: SocialPlatform;
  success: boolean;
  externalPostId?: string;
  permalinkUrl?: string | null;
  error?: string;
}

function normalizeTargets(raw: unknown): SocialPlatform[] {
  if (!Array.isArray(raw)) return ["facebook"];
  const valid = raw.filter(
    (v): v is SocialPlatform => v === "facebook" || v === "instagram"
  );
  return valid.length > 0 ? Array.from(new Set(valid)) : ["facebook"];
}

export function mapConnectionRowToSummary(
  row: Record<string, unknown>
): SocialConnectionSummary {
  return {
    id: String(row.id),
    dealershipId: String(row.dealership_id),
    provider: "meta",
    status:
      row.status === "expired" || row.status === "disconnected"
        ? row.status
        : "connected",
    facebookPageId: String(row.facebook_page_id),
    facebookPageName: String(row.facebook_page_name),
    facebookPagePictureUrl:
      typeof row.facebook_page_picture_url === "string"
        ? row.facebook_page_picture_url
        : null,
    instagramAccountId:
      typeof row.instagram_account_id === "string" ? row.instagram_account_id : null,
    instagramUsername:
      typeof row.instagram_username === "string" ? row.instagram_username : null,
    instagramProfilePictureUrl:
      typeof row.instagram_profile_picture_url === "string"
        ? row.instagram_profile_picture_url
        : null,
    autoPostOnPublish: Boolean(row.auto_post_on_publish),
    autoPostTargets: normalizeTargets(row.auto_post_targets),
    defaultHashtags:
      typeof row.default_hashtags === "string" && row.default_hashtags.trim()
        ? row.default_hashtags
        : DEFAULT_SOCIAL_HASHTAGS,
    connectedAt: String(row.connected_at || row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.connected_at || new Date().toISOString()),
  };
}

/**
 * Fetches safe public-to-tenant metadata for the dealership's connected Meta account.
 * NEVER returns access_token_encrypted or plaintext tokens.
 */
export async function getSocialConnectionSummary(
  dealershipId: string
): Promise<SocialConnectionSummary | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;

  try {
    const { data, error } = await admin
      .from("social_connections")
      .select(
        "id, dealership_id, provider, status, facebook_page_id, facebook_page_name, facebook_page_picture_url, instagram_account_id, instagram_username, instagram_profile_picture_url, auto_post_on_publish, auto_post_targets, default_hashtags, connected_at, updated_at"
      )
      .eq("dealership_id", dealershipId)
      .eq("provider", "meta")
      .neq("status", "disconnected")
      .maybeSingle();

    if (error || !data) return null;
    return mapConnectionRowToSummary(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function getRecentSocialPostLogs(
  dealershipId: string,
  limit = 20
): Promise<SocialPostLogItem[]> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return [];

  try {
    const { data: rows, error } = await admin
      .from("social_post_logs")
      .select(
        "id, vehicle_id, platform, post_type, status, external_post_id, permalink_url, caption, media_urls, error_message, triggered_by, created_at"
      )
      .eq("dealership_id", dealershipId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !rows || rows.length === 0) return [];

    const vehicleIds = Array.from(
      new Set(
        rows
          .map((r) => (typeof r.vehicle_id === "string" ? r.vehicle_id : null))
          .filter((id): id is string => Boolean(id))
      )
    );

    const vehicleTitleMap = new Map<string, string>();
    if (vehicleIds.length > 0) {
      const { data: vehicles } = await admin
        .from("vehicles")
        .select("id, year, make, model, stock_number")
        .eq("dealership_id", dealershipId)
        .in("id", vehicleIds);
      for (const v of vehicles || []) {
        vehicleTitleMap.set(
          String(v.id),
          `${v.year} ${v.make} ${v.model} (#${v.stock_number})`
        );
      }
    }

    return rows.map((row) => ({
      id: String(row.id),
      vehicleId: typeof row.vehicle_id === "string" ? row.vehicle_id : null,
      vehicleTitle:
        typeof row.vehicle_id === "string"
          ? vehicleTitleMap.get(row.vehicle_id) || null
          : null,
      platform: row.platform === "instagram" ? "instagram" : "facebook",
      postType:
        row.post_type === "price_drop" ||
        row.post_type === "just_sold" ||
        row.post_type === "custom"
          ? row.post_type
          : "new_arrival",
      status: row.status === "published" ? "published" : "failed",
      externalPostId:
        typeof row.external_post_id === "string" ? row.external_post_id : null,
      permalinkUrl: typeof row.permalink_url === "string" ? row.permalink_url : null,
      caption: String(row.caption || ""),
      mediaUrls: Array.isArray(row.media_urls)
        ? row.media_urls.map((u) => String(u))
        : [],
      errorMessage:
        typeof row.error_message === "string" ? row.error_message : null,
      triggeredBy: row.triggered_by === "auto_publish" ? "auto_publish" : "manual",
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

/**
 * Encrypts the Meta Page Access Token and upserts the tenant's Meta social connection.
 */
export async function saveMetaSocialConnection(params: {
  dealershipId: string;
  userId?: string | null;
  page: ManagedMetaPage;
  tokenExpiresAtIso?: string | null;
}): Promise<{ success: boolean; connection?: SocialConnectionSummary; error?: string }> {
  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, error: "Database service unavailable." };
  }

  const nowIso = new Date().toISOString();
  const encryptedToken = encryptSocialToken(params.page.pageAccessToken);

  const defaultTargets: SocialPlatform[] = params.page.instagramAccountId
    ? ["facebook", "instagram"]
    : ["facebook"];

  const { data: existing } = await admin
    .from("social_connections")
    .select("auto_post_on_publish, auto_post_targets, default_hashtags")
    .eq("dealership_id", params.dealershipId)
    .eq("provider", "meta")
    .maybeSingle();

  const { data, error } = await admin
    .from("social_connections")
    .upsert(
      {
        dealership_id: params.dealershipId,
        provider: "meta",
        status: "connected",
        facebook_page_id: params.page.facebookPageId,
        facebook_page_name: params.page.facebookPageName,
        facebook_page_picture_url: params.page.facebookPagePictureUrl,
        instagram_account_id: params.page.instagramAccountId,
        instagram_username: params.page.instagramUsername,
        instagram_profile_picture_url: params.page.instagramProfilePictureUrl,
        access_token_encrypted: encryptedToken,
        token_expires_at: params.tokenExpiresAtIso || null,
        auto_post_on_publish: existing ? Boolean(existing.auto_post_on_publish) : false,
        auto_post_targets: existing
          ? normalizeTargets(existing.auto_post_targets)
          : defaultTargets,
        default_hashtags:
          existing && typeof existing.default_hashtags === "string"
            ? existing.default_hashtags
            : DEFAULT_SOCIAL_HASHTAGS,
        connected_by:
          params.userId && /^[0-9a-f-]{36}$/i.test(params.userId)
            ? params.userId
            : null,
        connected_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: "dealership_id,provider" }
    )
    .select(
      "id, dealership_id, provider, status, facebook_page_id, facebook_page_name, facebook_page_picture_url, instagram_account_id, instagram_username, instagram_profile_picture_url, auto_post_on_publish, auto_post_targets, default_hashtags, connected_at, updated_at"
    )
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message || "Failed to save Facebook & Instagram connection.",
    };
  }

  try {
    await admin.from("audit_logs").insert({
      dealership_id: params.dealershipId,
      actor_id:
        params.userId && /^[0-9a-f-]{36}$/i.test(params.userId) ? params.userId : null,
      action: "social_meta_connected",
      resource_type: "social_connections",
      resource_id: String(data.id),
      metadata: {
        facebook_page_id: params.page.facebookPageId,
        facebook_page_name: params.page.facebookPageName,
        instagram_username: params.page.instagramUsername,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  return {
    success: true,
    connection: mapConnectionRowToSummary(data as Record<string, unknown>),
  };
}

/**
 * Loads public Cloudflare R2 photo URLs for a vehicle scoped strictly to `dealershipId`.
 */
export async function fetchVehiclePublicPhotoUrls(
  dealershipId: string,
  vehicleId: string
): Promise<string[]> {
  const admin = createServiceRoleClient();
  if (!admin) return [];

  const { data: mediaRows } = await admin
    .from("vehicle_media")
    .select("storage_key")
    .eq("dealership_id", dealershipId)
    .eq("vehicle_id", vehicleId)
    .eq("is_public", true)
    .order("sort_order", { ascending: true })
    .limit(10);

  return (mediaRows || [])
    .map((m) => resolvePublicMediaUrl(String(m.storage_key || "")))
    .filter((url) => /^https?:\/\//i.test(url));
}

/**
 * Publishes a vehicle post to the dealership's connected Facebook Page and/or
 * Instagram Business account, logging every attempt into `social_post_logs`.
 */
export async function publishVehicleToSocialPlatforms(params: {
  dealershipId: string;
  vehicleId: string;
  platforms: SocialPlatform[];
  postType: SocialPostType;
  caption?: string;
  imageUrls?: string[];
  triggeredBy?: "manual" | "auto_publish";
  actorUserId?: string | null;
}): Promise<{
  success: boolean;
  outcomes: PlatformPublishOutcome[];
  error?: string;
}> {
  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, outcomes: [], error: "Database service unavailable." };
  }

  const uniquePlatforms = Array.from(new Set(params.platforms)).filter(
    (p): p is SocialPlatform => p === "facebook" || p === "instagram"
  );
  if (uniquePlatforms.length === 0) {
    return {
      success: false,
      outcomes: [],
      error: "Select at least one platform (Facebook or Instagram).",
    };
  }

  const [{ data: conn }, { data: vehicleRow }, { data: dealerRow }] = await Promise.all([
    admin
      .from("social_connections")
      .select("*")
      .eq("dealership_id", params.dealershipId)
      .eq("provider", "meta")
      .eq("status", "connected")
      .maybeSingle(),
    admin
      .from("vehicles")
      .select("*")
      .eq("id", params.vehicleId)
      .eq("dealership_id", params.dealershipId)
      .maybeSingle(),
    admin
      .from("dealerships")
      .select("name, slug, primary_domain")
      .eq("id", params.dealershipId)
      .maybeSingle(),
  ]);

  if (!conn) {
    return {
      success: false,
      outcomes: [],
      error:
        "No Facebook Page or Instagram account connected yet. Connect your Meta account in Marketing → Social Media first.",
    };
  }

  if (!vehicleRow) {
    return { success: false, outcomes: [], error: "Vehicle not found in your inventory." };
  }

  const pageAccessToken = decryptSocialToken(
    typeof conn.access_token_encrypted === "string" ? conn.access_token_encrypted : null
  );
  if (!pageAccessToken) {
    return {
      success: false,
      outcomes: [],
      error:
        "Stored Facebook access token could not be decrypted. Please reconnect your Facebook & Instagram page.",
    };
  }

  const vehicle = vehicleRow as unknown as Vehicle;
  const dealershipName = String(dealerRow?.name || "Our Dealership");
  const vehicleUrl = buildDealershipVehicleUrl({
    slug: vehicle.slug,
    primaryDomain: typeof dealerRow?.primary_domain === "string" ? dealerRow.primary_domain : null,
    dealershipSlug: typeof dealerRow?.slug === "string" ? dealerRow.slug : null,
  });

  const finalCaption =
    params.caption?.trim() ||
    buildVehicleSocialCaption({
      vehicle,
      dealershipName,
      vehicleUrl,
      postType: params.postType,
      hashtags:
        typeof conn.default_hashtags === "string"
          ? conn.default_hashtags
          : DEFAULT_SOCIAL_HASHTAGS,
    });

  const resolvedImages =
    params.imageUrls && params.imageUrls.length > 0
      ? params.imageUrls.map((u) => resolvePublicMediaUrl(u)).filter((u) => /^https?:\/\//i.test(u))
      : await fetchVehiclePublicPhotoUrls(params.dealershipId, params.vehicleId);

  const actorUuid =
    params.actorUserId && /^[0-9a-f-]{36}$/i.test(params.actorUserId)
      ? params.actorUserId
      : null;
  const triggeredBy = params.triggeredBy || "manual";
  const outcomes: PlatformPublishOutcome[] = [];

  for (const platform of uniquePlatforms) {
    try {
      if (platform === "facebook") {
        const res = await publishToFacebookPage({
          pageId: String(conn.facebook_page_id),
          pageAccessToken,
          caption: finalCaption,
          imageUrls: resolvedImages,
          linkUrl: vehicleUrl,
        });

        await admin.from("social_post_logs").insert({
          dealership_id: params.dealershipId,
          vehicle_id: params.vehicleId,
          platform: "facebook",
          post_type: params.postType,
          status: "published",
          external_post_id: res.externalPostId,
          permalink_url: res.permalinkUrl,
          caption: finalCaption,
          media_urls: resolvedImages,
          triggered_by: triggeredBy,
          created_by: actorUuid,
        });

        outcomes.push({
          platform: "facebook",
          success: true,
          externalPostId: res.externalPostId,
          permalinkUrl: res.permalinkUrl,
        });
      } else {
        const igAccountId =
          typeof conn.instagram_account_id === "string" ? conn.instagram_account_id : null;
        if (!igAccountId) {
          throw new Error(
            "No Instagram Business account is linked to your connected Facebook Page. Link your Instagram Professional account in Facebook Page Settings, then click Reconnect."
          );
        }

        const res = await publishToInstagramAccount({
          igAccountId,
          pageAccessToken,
          caption: finalCaption,
          imageUrls: resolvedImages,
        });

        await admin.from("social_post_logs").insert({
          dealership_id: params.dealershipId,
          vehicle_id: params.vehicleId,
          platform: "instagram",
          post_type: params.postType,
          status: "published",
          external_post_id: res.externalPostId,
          permalink_url: res.permalinkUrl,
          caption: finalCaption,
          media_urls: resolvedImages,
          triggered_by: triggeredBy,
          created_by: actorUuid,
        });

        outcomes.push({
          platform: "instagram",
          success: true,
          externalPostId: res.externalPostId,
          permalinkUrl: res.permalinkUrl,
        });
      }
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : `Failed to publish to ${platform}.`;

      await admin.from("social_post_logs").insert({
        dealership_id: params.dealershipId,
        vehicle_id: params.vehicleId,
        platform,
        post_type: params.postType,
        status: "failed",
        caption: finalCaption,
        media_urls: resolvedImages,
        error_message: errorMsg,
        triggered_by: triggeredBy,
        created_by: actorUuid,
      });

      // Mark connection expired if Meta reports OAuth token expiry (code 190)
      if (/session has expired|error validating access token|code 190/i.test(errorMsg)) {
        await admin
          .from("social_connections")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("id", conn.id)
          .eq("dealership_id", params.dealershipId);
      }

      outcomes.push({
        platform,
        success: false,
        error: errorMsg,
      });
    }
  }

  const anySucceeded = outcomes.some((o) => o.success);
  return {
    success: anySucceeded,
    outcomes,
    error: anySucceeded ? undefined : outcomes.map((o) => `${o.platform}: ${o.error}`).join(" | "),
  };
}

/**
 * Non-blocking hook triggered when a vehicle transitions to `published` in Inventory.
 * Only executes if the dealership explicitly enabled `auto_post_on_publish` and
 * has not already auto-posted this vehicle.
 */
export async function maybeAutoPostPublishedVehicle(params: {
  dealershipId: string;
  vehicleId: string;
  actorUserId?: string | null;
}): Promise<void> {
  if (process.env.NODE_ENV === "test") return;
  const admin = createServiceRoleClient();
  if (!admin) return;

  try {
    const { data: conn } = await admin
      .from("social_connections")
      .select("id, auto_post_on_publish, auto_post_targets, instagram_account_id")
      .eq("dealership_id", params.dealershipId)
      .eq("provider", "meta")
      .eq("status", "connected")
      .maybeSingle();

    if (!conn || !conn.auto_post_on_publish) return;

    // Avoid duplicate auto-posts for the same vehicle
    const { count } = await admin
      .from("social_post_logs")
      .select("id", { count: "exact", head: true })
      .eq("dealership_id", params.dealershipId)
      .eq("vehicle_id", params.vehicleId)
      .eq("triggered_by", "auto_publish")
      .eq("status", "published");

    if (typeof count === "number" && count > 0) return;

    const targets = normalizeTargets(conn.auto_post_targets).filter(
      (t) => t === "facebook" || Boolean(conn.instagram_account_id)
    );
    if (targets.length === 0) return;

    await publishVehicleToSocialPlatforms({
      dealershipId: params.dealershipId,
      vehicleId: params.vehicleId,
      platforms: targets,
      postType: "new_arrival",
      triggeredBy: "auto_publish",
      actorUserId: params.actorUserId,
    });
  } catch (err) {
    console.error("[Social Auto-Post] Non-blocking publish error:", err);
  }
}
