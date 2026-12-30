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
  fetchMetaFormRecentLeads,
  fetchMetaLeadgenDetails,
  fetchMetaPageLeadForms,
  publishToFacebookPage,
  publishToInstagramAccount,
  subscribePageToLeadgenWebhook,
  unsubscribePageFromLeadgenWebhook,
  type ManagedMetaPage,
  type MetaLeadgenDetailResponse,
} from "@/lib/social/meta-graph";
import {
  buildMetaLeadAdActivityNote,
  matchTenantVehicleForMetaLead,
  parseMetaLeadFieldData,
} from "@/lib/social/lead-ads";
import { upsertTenantCustomerContact } from "@/lib/crm/contact-upsert";
import { resolveAutoAssigneeForLead } from "@/lib/crm/assignment-actions";
import { notifyOnNewLead } from "@/lib/crm/notifications";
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
  leadAdsEnabled: boolean;
  leadAdsSubscribedAt: string | null;
  leadAdsLastReceivedAt: string | null;
  connectedAt: string;
  updatedAt: string;
}

export interface MetaLeadAdEventItem {
  id: string;
  leadgenId: string;
  formName: string | null;
  adName: string | null;
  campaignName: string | null;
  platform: "facebook" | "instagram";
  leadId: string | null;
  buyerName: string | null;
  buyerEmail: string | null;
  buyerPhone: string | null;
  status: "ingested" | "duplicate" | "failed";
  errorMessage: string | null;
  createdAt: string;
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
    leadAdsEnabled: Boolean(row.lead_ads_enabled),
    leadAdsSubscribedAt:
      typeof row.lead_ads_subscribed_at === "string"
        ? row.lead_ads_subscribed_at
        : null,
    leadAdsLastReceivedAt:
      typeof row.lead_ads_last_received_at === "string"
        ? row.lead_ads_last_received_at
        : null,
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
        "id, dealership_id, provider, status, facebook_page_id, facebook_page_name, facebook_page_picture_url, instagram_account_id, instagram_username, instagram_profile_picture_url, auto_post_on_publish, auto_post_targets, default_hashtags, lead_ads_enabled, lead_ads_subscribed_at, lead_ads_last_received_at, connected_at, updated_at"
      )
      .eq("dealership_id", dealershipId)
      .eq("provider", "meta")
      .neq("status", "disconnected")
      .maybeSingle();

    if (!error && data) {
      return mapConnectionRowToSummary(data as Record<string, unknown>);
    }

    // Fallback if Phase 2 migration columns have not been applied yet
    if (error) {
      const fallback = await admin
        .from("social_connections")
        .select(
          "id, dealership_id, provider, status, facebook_page_id, facebook_page_name, facebook_page_picture_url, instagram_account_id, instagram_username, instagram_profile_picture_url, auto_post_on_publish, auto_post_targets, default_hashtags, connected_at, updated_at"
        )
        .eq("dealership_id", dealershipId)
        .eq("provider", "meta")
        .neq("status", "disconnected")
        .maybeSingle();
      if (!fallback.error && fallback.data) {
        return mapConnectionRowToSummary(fallback.data as Record<string, unknown>);
      }
    }

    return null;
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

export async function getRecentMetaLeadAdEvents(
  dealershipId: string,
  limit = 15
): Promise<MetaLeadAdEventItem[]> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return [];

  try {
    const { data, error } = await admin
      .from("meta_lead_ad_events")
      .select(
        "id, leadgen_id, form_name, ad_name, campaign_name, platform, lead_id, buyer_name, buyer_email, buyer_phone, status, error_message, created_at"
      )
      .eq("dealership_id", dealershipId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !data) return [];

    return data.map((row) => ({
      id: String(row.id),
      leadgenId: String(row.leadgen_id),
      formName: typeof row.form_name === "string" ? row.form_name : null,
      adName: typeof row.ad_name === "string" ? row.ad_name : null,
      campaignName: typeof row.campaign_name === "string" ? row.campaign_name : null,
      platform: row.platform === "instagram" ? "instagram" : "facebook",
      leadId: typeof row.lead_id === "string" ? row.lead_id : null,
      buyerName: typeof row.buyer_name === "string" ? row.buyer_name : null,
      buyerEmail: typeof row.buyer_email === "string" ? row.buyer_email : null,
      buyerPhone: typeof row.buyer_phone === "string" ? row.buyer_phone : null,
      status:
        row.status === "ingested" || row.status === "duplicate" ? row.status : "failed",
      errorMessage:
        typeof row.error_message === "string" ? row.error_message : null,
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

/**
 * Idempotently ingests a single Meta (Facebook or Instagram) Lead Ad submission
 * into the dealership's CRM (`customers`, `leads`, `lead_activities`, `meta_lead_ad_events`),
 * applying CRM auto-assignment rules and instant lead notifications.
 */
export async function ingestMetaLeadAdSubmission(params: {
  dealershipId: string;
  facebookPageId: string;
  pageAccessToken: string;
  leadgenId: string;
  formId?: string | null;
  formName?: string | null;
  adId?: string | null;
  prefetchedLead?: MetaLeadgenDetailResponse | null;
}): Promise<{
  status: "ingested" | "duplicate" | "failed";
  leadId?: string | null;
  error?: string;
}> {
  const admin = createServiceRoleClient();
  if (!admin) {
    return { status: "failed", error: "Database service unavailable." };
  }

  // 1. Idempotency check by (dealership_id, leadgen_id)
  const { data: existingEvent } = await admin
    .from("meta_lead_ad_events")
    .select("id, lead_id, status")
    .eq("dealership_id", params.dealershipId)
    .eq("leadgen_id", params.leadgenId)
    .maybeSingle();

  if (existingEvent && existingEvent.status === "ingested") {
    return {
      status: "duplicate",
      leadId: typeof existingEvent.lead_id === "string" ? existingEvent.lead_id : null,
    };
  }

  try {
    const detail =
      params.prefetchedLead ||
      (await fetchMetaLeadgenDetails({
        leadgenId: params.leadgenId,
        pageAccessToken: params.pageAccessToken,
      }));

    const platform: "facebook" | "instagram" =
      detail.platform?.toLowerCase() === "ig" ||
      detail.platform?.toLowerCase() === "instagram"
        ? "instagram"
        : "facebook";

    const parsed = parseMetaLeadFieldData(detail.field_data, {
      adName: detail.ad_name,
      formName: params.formName,
    });

    // Best-effort tenant-scoped vehicle matching
    const { data: dealerVehicles } = await admin
      .from("vehicles")
      .select("id, branch_id, stock_number, year, make, model, variant, condition")
      .eq("dealership_id", params.dealershipId)
      .is("deleted_at", null)
      .limit(200);

    const matchedVehicle = matchTenantVehicleForMetaLead(
      (dealerVehicles || []).map((v) => ({
        id: String(v.id),
        branch_id: typeof v.branch_id === "string" ? v.branch_id : null,
        stock_number: String(v.stock_number || ""),
        year: Number(v.year || 0),
        make: String(v.make || ""),
        model: String(v.model || ""),
        variant: typeof v.variant === "string" ? v.variant : null,
        condition: typeof v.condition === "string" ? v.condition : null,
      })),
      [parsed.vehicleQuery, detail.ad_name, detail.campaign_name, params.formName]
    );

    const matchedVehicleTitle = matchedVehicle
      ? `${matchedVehicle.year} ${matchedVehicle.make} ${matchedVehicle.model}`.trim()
      : null;

    // Auto-save / enrich deduplicated CRM contact
    const { customerId, error: custErr } = await upsertTenantCustomerContact(admin, {
      dealershipId: params.dealershipId,
      name: parsed.buyerName,
      email: parsed.buyerEmail,
      phone: parsed.buyerPhone,
    });

    if (!customerId) {
      throw new Error(custErr || "Could not create CRM contact for Meta Lead Ad.");
    }

    // Evaluate CRM Teams & Auto-Assignment rules
    const autoAssign = await resolveAutoAssigneeForLead({
      dealershipId: params.dealershipId,
      rawSource: "website_enquiry",
      stage: "new",
      vehicleId: matchedVehicle?.id,
    });

    const { data: createdLead, error: leadErr } = await admin
      .from("leads")
      .insert({
        dealership_id: params.dealershipId,
        customer_id: customerId,
        vehicle_id: matchedVehicle?.id || null,
        assigned_user_id: autoAssign?.assignedUserId || null,
        stage: "new",
      })
      .select("id")
      .single();

    if (leadErr || !createdLead?.id) {
      throw new Error(leadErr?.message || "Failed to insert CRM lead.");
    }

    const leadId = String(createdLead.id);
    const noteText = buildMetaLeadAdActivityNote({
      platform,
      parsed,
      campaignName: detail.campaign_name || null,
      adName: detail.ad_name || null,
      formName: params.formName || null,
      matchedVehicleTitle,
    });

    await admin.from("lead_activities").insert({
      dealership_id: params.dealershipId,
      lead_id: leadId,
      activity_type: "note",
      details: {
        channel: "meta_lead_ad",
        platform,
        leadgenId: params.leadgenId,
        formId: detail.form_id || params.formId || null,
        formName: params.formName || null,
        adId: detail.ad_id || params.adId || null,
        adName: detail.ad_name || null,
        campaignName: detail.campaign_name || null,
        customAnswers: parsed.customAnswers,
        note: noteText,
      },
    });

    const nowIso = new Date().toISOString();

    await admin.from("meta_lead_ad_events").upsert(
      {
        dealership_id: params.dealershipId,
        facebook_page_id: params.facebookPageId,
        leadgen_id: params.leadgenId,
        form_id: detail.form_id || params.formId || null,
        form_name: params.formName || null,
        ad_id: detail.ad_id || params.adId || null,
        ad_name: detail.ad_name || null,
        campaign_name: detail.campaign_name || null,
        platform,
        lead_id: leadId,
        buyer_name: parsed.buyerName,
        buyer_email: parsed.buyerEmail || null,
        buyer_phone: parsed.buyerPhone || null,
        status: "ingested",
        error_message: null,
        raw_fields: parsed.rawMap,
      },
      { onConflict: "dealership_id,leadgen_id" }
    );

    await admin
      .from("social_connections")
      .update({
        lead_ads_last_received_at: nowIso,
        updated_at: nowIso,
      })
      .eq("dealership_id", params.dealershipId)
      .eq("provider", "meta");

    void notifyOnNewLead({
      dealershipId: params.dealershipId,
      leadId,
      buyerName: parsed.buyerName,
      buyerPhone: parsed.buyerPhone,
      buyerEmail: parsed.buyerEmail,
      vehicleTitle: matchedVehicleTitle || undefined,
      source: platform === "instagram" ? "Instagram Lead Ad" : "Facebook Lead Ad",
      message: noteText,
      assigneeName: autoAssign?.assigneeName,
      assigneeEmail: autoAssign?.assigneeEmail,
      ruleName: autoAssign?.ruleName,
    });

    return { status: "ingested", leadId };
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : "Failed to ingest Meta Lead Ad.";

    await admin.from("meta_lead_ad_events").upsert(
      {
        dealership_id: params.dealershipId,
        facebook_page_id: params.facebookPageId,
        leadgen_id: params.leadgenId,
        form_id: params.formId || null,
        form_name: params.formName || null,
        ad_id: params.adId || null,
        platform: "facebook",
        status: "failed",
        error_message: errorMsg,
      },
      { onConflict: "dealership_id,leadgen_id" }
    );

    return { status: "failed", error: errorMsg };
  }
}

/**
 * Enables or disables real-time Facebook & Instagram Lead Ads webhook delivery
 * for the dealership's connected Facebook Page.
 */
export async function setDealershipLeadAdsSubscription(params: {
  dealershipId: string;
  enabled: boolean;
  actorUserId?: string | null;
}): Promise<{ success: boolean; error?: string; needsPermissionUpgrade?: boolean }> {
  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, error: "Database service unavailable." };
  }

  const { data: conn } = await admin
    .from("social_connections")
    .select("id, facebook_page_id, access_token_encrypted")
    .eq("dealership_id", params.dealershipId)
    .eq("provider", "meta")
    .eq("status", "connected")
    .maybeSingle();

  if (!conn) {
    return {
      success: false,
      error: "Connect your Facebook Page first before enabling Lead Ads Sync.",
    };
  }

  const pageAccessToken = decryptSocialToken(
    typeof conn.access_token_encrypted === "string" ? conn.access_token_encrypted : null
  );
  if (!pageAccessToken) {
    return {
      success: false,
      error: "Stored Page token could not be decrypted. Please reconnect your Facebook Page.",
    };
  }

  try {
    if (params.enabled) {
      await subscribePageToLeadgenWebhook({
        pageId: String(conn.facebook_page_id),
        pageAccessToken,
      });
    } else {
      await unsubscribePageFromLeadgenWebhook({
        pageId: String(conn.facebook_page_id),
        pageAccessToken,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Meta webhook subscription failed.";
    const needsPerm = /permission|leads_retrieval|pages_manage_metadata|#200|#10/i.test(msg);
    return {
      success: false,
      error: msg,
      needsPermissionUpgrade: needsPerm,
    };
  }

  const nowIso = new Date().toISOString();
  const { error: updateErr } = await admin
    .from("social_connections")
    .update({
      lead_ads_enabled: params.enabled,
      lead_ads_subscribed_at: params.enabled ? nowIso : null,
      updated_at: nowIso,
    })
    .eq("id", conn.id)
    .eq("dealership_id", params.dealershipId);

  if (updateErr) {
    return { success: false, error: updateErr.message };
  }

  try {
    await admin.from("audit_logs").insert({
      dealership_id: params.dealershipId,
      actor_id:
        params.actorUserId && /^[0-9a-f-]{36}$/i.test(params.actorUserId)
          ? params.actorUserId
          : null,
      action: params.enabled
        ? "social_lead_ads_enabled"
        : "social_lead_ads_disabled",
      resource_type: "social_connections",
      resource_id: String(conn.id),
      metadata: { facebook_page_id: conn.facebook_page_id },
    });
  } catch {
    // Non-blocking audit log
  }

  return { success: true };
}

/**
 * Manual catch-up sync: pulls recent leads across all Meta Lead Forms on the
 * dealership's connected Page and idempotently ingests any missed leads into CRM.
 */
export async function syncMissedMetaLeadAdsForDealership(params: {
  dealershipId: string;
}): Promise<{
  success: boolean;
  formsChecked: number;
  ingested: number;
  duplicates: number;
  failed: number;
  error?: string;
  needsPermissionUpgrade?: boolean;
}> {
  const admin = createServiceRoleClient();
  if (!admin) {
    return {
      success: false,
      formsChecked: 0,
      ingested: 0,
      duplicates: 0,
      failed: 0,
      error: "Database service unavailable.",
    };
  }

  const { data: conn } = await admin
    .from("social_connections")
    .select("facebook_page_id, access_token_encrypted")
    .eq("dealership_id", params.dealershipId)
    .eq("provider", "meta")
    .eq("status", "connected")
    .maybeSingle();

  if (!conn) {
    return {
      success: false,
      formsChecked: 0,
      ingested: 0,
      duplicates: 0,
      failed: 0,
      error: "Connect your Facebook Page first.",
    };
  }

  const pageAccessToken = decryptSocialToken(
    typeof conn.access_token_encrypted === "string" ? conn.access_token_encrypted : null
  );
  if (!pageAccessToken) {
    return {
      success: false,
      formsChecked: 0,
      ingested: 0,
      duplicates: 0,
      failed: 0,
      error: "Stored Page token expired. Please reconnect your Facebook Page.",
    };
  }

  try {
    const forms = await fetchMetaPageLeadForms({
      pageId: String(conn.facebook_page_id),
      pageAccessToken,
    });

    let ingested = 0;
    let duplicates = 0;
    let failed = 0;

    for (const form of forms.slice(0, 10)) {
      const recentLeads = await fetchMetaFormRecentLeads({
        formId: form.id,
        pageAccessToken,
        limit: 15,
      });

      for (const lead of recentLeads) {
        if (!lead?.id) continue;
        const outcome = await ingestMetaLeadAdSubmission({
          dealershipId: params.dealershipId,
          facebookPageId: String(conn.facebook_page_id),
          pageAccessToken,
          leadgenId: String(lead.id),
          formId: form.id,
          formName: form.name,
          adId: lead.ad_id || null,
          prefetchedLead: lead,
        });

        if (outcome.status === "ingested") ingested += 1;
        else if (outcome.status === "duplicate") duplicates += 1;
        else failed += 1;
      }
    }

    return {
      success: true,
      formsChecked: forms.length,
      ingested,
      duplicates,
      failed,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to sync Meta Lead Ads.";
    const needsPerm = /permission|leads_retrieval|#200|#10/i.test(msg);
    return {
      success: false,
      formsChecked: 0,
      ingested: 0,
      duplicates: 0,
      failed: 0,
      error: msg,
      needsPermissionUpgrade: needsPerm,
    };
  }
}
