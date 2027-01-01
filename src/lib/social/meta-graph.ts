export const META_GRAPH_VERSION = "v21.0";
export const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
export const META_OAUTH_DIALOG_BASE = `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`;

/**
 * Exact Phase 1 Meta permissions required for per-dealership Facebook Page
 * and linked Instagram Business account publishing.
 */
export const META_PHASE1_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "pages_manage_metadata",
  "instagram_basic",
  "instagram_content_publish",
  "business_management",
] as const;

export const META_LEAD_ADS_EXTRA_SCOPES = [
  "leads_retrieval",
] as const;

export const META_MESSAGING_EXTRA_SCOPES = [
  "pages_messaging",
  "instagram_manage_messages",
] as const;

export interface MetaParticipantProfile {
  name: string | null;
  username: string | null;
}

export interface MetaLeadgenDetailResponse {
  id: string;
  created_time?: string;
  field_data?: Array<{ name: string; values?: string[] }>;
  ad_id?: string;
  ad_name?: string;
  adset_name?: string;
  campaign_id?: string;
  campaign_name?: string;
  form_id?: string;
  platform?: string;
  is_organic?: boolean;
}

export interface MetaLeadgenFormSummary {
  id: string;
  name: string;
  status?: string;
  leadsCount: number;
}

export interface ManagedMetaPage {
  facebookPageId: string;
  facebookPageName: string;
  facebookPagePictureUrl: string | null;
  pageAccessToken: string;
  instagramAccountId: string | null;
  instagramUsername: string | null;
  instagramProfilePictureUrl: string | null;
}

export interface MetaPublishResult {
  externalPostId: string;
  permalinkUrl: string | null;
}

export function getMetaAppCredentials(): {
  appId: string;
  appSecret: string;
  configured: boolean;
} {
  const appId = process.env.META_APP_ID?.trim() || "";
  const appSecret = process.env.META_APP_SECRET?.trim() || "";
  return {
    appId,
    appSecret,
    configured: Boolean(appId && appSecret),
  };
}

export function buildMetaOAuthAuthorizeUrl(params: {
  state: string;
  redirectUri: string;
  appId?: string;
  includeLeadAds?: boolean;
  includeMessaging?: boolean;
}): string {
  const appId = params.appId || getMetaAppCredentials().appId;
  const scopeSet = new Set<string>(META_PHASE1_SCOPES);
  if (params.includeLeadAds) {
    META_LEAD_ADS_EXTRA_SCOPES.forEach((s) => scopeSet.add(s));
  }
  if (params.includeMessaging) {
    META_MESSAGING_EXTRA_SCOPES.forEach((s) => scopeSet.add(s));
  }
  const url = new URL(META_OAUTH_DIALOG_BASE);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", Array.from(scopeSet).join(","));
  // Prompt dealer to select which Facebook Pages & IG accounts to grant
  url.searchParams.set("auth_type", "rerequest");
  return url.toString();
}

interface MetaGraphErrorShape {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    error_user_msg?: string;
  };
}

async function metaGraphJson<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & MetaGraphErrorShape;
  if (!res.ok || data.error) {
    const errMsg =
      data.error?.error_user_msg ||
      data.error?.message ||
      `Meta Graph API request failed (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
  return data;
}

/**
 * Exchanges OAuth `code` for a short-lived User token, then upgrades it to a 60-day
 * long-lived User token so subsequent `/me/accounts` returns never-expiring Page tokens.
 */
export async function exchangeCodeForLongLivedUserToken(params: {
  code: string;
  redirectUri: string;
}): Promise<{ accessToken: string; expiresAtIso: string | null }> {
  const { appId, appSecret, configured } = getMetaAppCredentials();
  if (!configured) {
    throw new Error("META_APP_ID and META_APP_SECRET are not configured on the server.");
  }

  const shortUrl = new URL(`${META_GRAPH_BASE}/oauth/access_token`);
  shortUrl.searchParams.set("client_id", appId);
  shortUrl.searchParams.set("client_secret", appSecret);
  shortUrl.searchParams.set("redirect_uri", params.redirectUri);
  shortUrl.searchParams.set("code", params.code);

  const shortData = await metaGraphJson<{ access_token: string; expires_in?: number }>(
    shortUrl.toString()
  );

  // Upgrade to long-lived User token
  const longUrl = new URL(`${META_GRAPH_BASE}/oauth/access_token`);
  longUrl.searchParams.set("grant_type", "fb_exchange_token");
  longUrl.searchParams.set("client_id", appId);
  longUrl.searchParams.set("client_secret", appSecret);
  longUrl.searchParams.set("fb_exchange_token", shortData.access_token);

  try {
    const longData = await metaGraphJson<{ access_token: string; expires_in?: number }>(
      longUrl.toString()
    );
    const expiresAtIso =
      typeof longData.expires_in === "number" && longData.expires_in > 0
        ? new Date(Date.now() + longData.expires_in * 1000).toISOString()
        : null;
    return { accessToken: longData.access_token, expiresAtIso };
  } catch {
    // Fallback to short-lived token if long-lived exchange fails in test apps
    const expiresAtIso =
      typeof shortData.expires_in === "number" && shortData.expires_in > 0
        ? new Date(Date.now() + shortData.expires_in * 1000).toISOString()
        : null;
    return { accessToken: shortData.access_token, expiresAtIso };
  }
}

/**
 * Best-effort lookup of the authorizing Meta user's ID (`/me?fields=id`) so
 * Meta's Data Deletion & Deauthorize callbacks can revoke the exact connection(s).
 */
export async function fetchMetaAuthorizedUserId(
  userAccessToken: string
): Promise<string | null> {
  try {
    const url = new URL(`${META_GRAPH_BASE}/me`);
    url.searchParams.set("fields", "id");
    url.searchParams.set("access_token", userAccessToken);
    const data = await metaGraphJson<{ id?: string }>(url.toString());
    const id = typeof data.id === "string" ? data.id.trim() : "";
    return id && /^[A-Za-z0-9_-]{3,64}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Fetches all Facebook Pages managed by the authenticated dealer along with any
 * linked Instagram Business/Creator accounts.
 */
export async function fetchManagedMetaPages(
  userAccessToken: string
): Promise<ManagedMetaPage[]> {
  const url = new URL(`${META_GRAPH_BASE}/me/accounts`);
  url.searchParams.set(
    "fields",
    "id,name,access_token,picture{url},instagram_business_account{id,username,profile_picture_url}"
  );
  url.searchParams.set("limit", "50");
  url.searchParams.set("access_token", userAccessToken);

  const response = await metaGraphJson<{
    data?: Array<{
      id: string;
      name: string;
      access_token?: string;
      picture?: { data?: { url?: string } };
      instagram_business_account?: {
        id: string;
        username?: string;
        profile_picture_url?: string;
      };
    }>;
  }>(url.toString());

  return (response.data || [])
    .filter((p) => Boolean(p.id && p.name && p.access_token))
    .map((p) => ({
      facebookPageId: String(p.id),
      facebookPageName: String(p.name),
      facebookPagePictureUrl: p.picture?.data?.url || null,
      pageAccessToken: String(p.access_token),
      instagramAccountId: p.instagram_business_account?.id
        ? String(p.instagram_business_account.id)
        : null,
      instagramUsername: p.instagram_business_account?.username
        ? String(p.instagram_business_account.username)
        : null,
      instagramProfilePictureUrl:
        p.instagram_business_account?.profile_picture_url || null,
    }));
}

/**
 * Publishes a vehicle post (link post, single photo, or multi-photo gallery)
 * directly to the dealership's connected Facebook Page.
 */
export async function publishToFacebookPage(params: {
  pageId: string;
  pageAccessToken: string;
  caption: string;
  imageUrls: string[];
  linkUrl?: string;
}): Promise<MetaPublishResult> {
  const validImages = params.imageUrls.filter((u) => /^https?:\/\//i.test(u)).slice(0, 10);

  if (validImages.length === 0) {
    // Text + link post
    const body = new URLSearchParams({
      message: params.caption,
      access_token: params.pageAccessToken,
    });
    if (params.linkUrl) body.set("link", params.linkUrl);

    const data = await metaGraphJson<{ id: string }>(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/feed`,
      { method: "POST", body }
    );
    return {
      externalPostId: data.id,
      permalinkUrl: `https://www.facebook.com/${data.id}`,
    };
  }

  if (validImages.length === 1) {
    // Single photo post
    const body = new URLSearchParams({
      url: validImages[0],
      caption: params.caption,
      published: "true",
      access_token: params.pageAccessToken,
    });
    const data = await metaGraphJson<{ id: string; post_id?: string }>(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/photos`,
      { method: "POST", body }
    );
    const postId = data.post_id || data.id;
    return {
      externalPostId: postId,
      permalinkUrl: `https://www.facebook.com/${postId}`,
    };
  }

  // Multi-photo post: upload unpublished photo containers first, then attach to feed post
  const uploadedIds: string[] = [];
  for (const imageUrl of validImages) {
    const uploadBody = new URLSearchParams({
      url: imageUrl,
      published: "false",
      access_token: params.pageAccessToken,
    });
    const uploaded = await metaGraphJson<{ id: string }>(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/photos`,
      { method: "POST", body: uploadBody }
    );
    if (uploaded.id) uploadedIds.push(uploaded.id);
  }

  if (uploadedIds.length === 0) {
    throw new Error("Could not upload vehicle photos to Facebook.");
  }

  const feedBody = new URLSearchParams({
    message: params.caption,
    access_token: params.pageAccessToken,
  });
  uploadedIds.forEach((mediaId, index) => {
    feedBody.set(`attached_media[${index}]`, JSON.stringify({ media_fbid: mediaId }));
  });

  const feedRes = await metaGraphJson<{ id: string }>(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/feed`,
    { method: "POST", body: feedBody }
  );

  return {
    externalPostId: feedRes.id,
    permalinkUrl: `https://www.facebook.com/${feedRes.id}`,
  };
}

async function waitForInstagramContainerReady(
  containerId: string,
  pageAccessToken: string,
  maxAttempts = 6
): Promise<void> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const statusUrl = new URL(`${META_GRAPH_BASE}/${encodeURIComponent(containerId)}`);
    statusUrl.searchParams.set("fields", "status_code");
    statusUrl.searchParams.set("access_token", pageAccessToken);
    try {
      const data = await metaGraphJson<{ status_code?: string }>(statusUrl.toString());
      if (data.status_code === "FINISHED") return;
      if (data.status_code === "ERROR") {
        throw new Error("Instagram rejected the uploaded vehicle image format.");
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("Instagram rejected")) {
        throw err;
      }
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
}

/**
 * Publishes a single-photo or multi-photo carousel post (up to 10 images)
 * to the dealership's linked Instagram Business/Creator account.
 */
export async function publishToInstagramAccount(params: {
  igAccountId: string;
  pageAccessToken: string;
  caption: string;
  imageUrls: string[];
}): Promise<MetaPublishResult> {
  const validImages = params.imageUrls.filter((u) => /^https?:\/\//i.test(u)).slice(0, 10);
  if (validImages.length === 0) {
    throw new Error(
      "Instagram requires at least 1 public vehicle photo. Upload a vehicle photo in Inventory first."
    );
  }

  let creationId: string;

  if (validImages.length === 1) {
    const containerBody = new URLSearchParams({
      image_url: validImages[0],
      caption: params.caption,
      access_token: params.pageAccessToken,
    });
    const container = await metaGraphJson<{ id: string }>(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.igAccountId)}/media`,
      { method: "POST", body: containerBody }
    );
    creationId = container.id;
  } else {
    // 2–10 images -> Instagram Carousel
    const childIds: string[] = [];
    for (const imgUrl of validImages) {
      const childBody = new URLSearchParams({
        image_url: imgUrl,
        is_carousel_item: "true",
        access_token: params.pageAccessToken,
      });
      const child = await metaGraphJson<{ id: string }>(
        `${META_GRAPH_BASE}/${encodeURIComponent(params.igAccountId)}/media`,
        { method: "POST", body: childBody }
      );
      if (child.id) childIds.push(child.id);
    }

    if (childIds.length < 2) {
      throw new Error("Could not prepare Instagram carousel images.");
    }

    const carouselBody = new URLSearchParams({
      media_type: "CAROUSEL",
      children: childIds.join(","),
      caption: params.caption,
      access_token: params.pageAccessToken,
    });
    const carousel = await metaGraphJson<{ id: string }>(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.igAccountId)}/media`,
      { method: "POST", body: carouselBody }
    );
    creationId = carousel.id;
  }

  await waitForInstagramContainerReady(creationId, params.pageAccessToken);

  const publishBody = new URLSearchParams({
    creation_id: creationId,
    access_token: params.pageAccessToken,
  });
  const published = await metaGraphJson<{ id: string }>(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.igAccountId)}/media_publish`,
    { method: "POST", body: publishBody }
  );

  // Best-effort permalink fetch
  let permalinkUrl: string | null = null;
  try {
    const permUrl = new URL(`${META_GRAPH_BASE}/${encodeURIComponent(published.id)}`);
    permUrl.searchParams.set("fields", "permalink");
    permUrl.searchParams.set("access_token", params.pageAccessToken);
    const permRes = await metaGraphJson<{ permalink?: string }>(permUrl.toString());
    if (permRes.permalink) permalinkUrl = permRes.permalink;
  } catch {
    // Non-fatal
  }

  return {
    externalPostId: published.id,
    permalinkUrl,
  };
}

/**
 * Subscribes a dealership's connected Facebook Page to Meta's `leadgen` webhook field
 * so Facebook & Instagram Lead Ad submissions arrive in real time.
 */
export async function subscribePageToLeadgenWebhook(params: {
  pageId: string;
  pageAccessToken: string;
}): Promise<{ success: boolean }> {
  const body = new URLSearchParams({
    subscribed_fields: "leadgen",
    access_token: params.pageAccessToken,
  });

  await metaGraphJson<{ success?: boolean }>(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/subscribed_apps`,
    { method: "POST", body }
  );
  return { success: true };
}

/**
 * Unsubscribes a dealership's Facebook Page from `leadgen` webhook notifications.
 */
export async function unsubscribePageFromLeadgenWebhook(params: {
  pageId: string;
  pageAccessToken: string;
}): Promise<{ success: boolean }> {
  const url = new URL(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/subscribed_apps`
  );
  url.searchParams.set("subscribed_fields", "leadgen");
  url.searchParams.set("access_token", params.pageAccessToken);

  await metaGraphJson<{ success?: boolean }>(url.toString(), { method: "DELETE" });
  return { success: true };
}

/**
 * Fetches full buyer details and form Q&As for a single Meta Lead Ad submission (`leadgen_id`).
 */
export async function fetchMetaLeadgenDetails(params: {
  leadgenId: string;
  pageAccessToken: string;
}): Promise<MetaLeadgenDetailResponse> {
  const url = new URL(`${META_GRAPH_BASE}/${encodeURIComponent(params.leadgenId)}`);
  url.searchParams.set(
    "fields",
    "id,created_time,field_data,ad_id,ad_name,adset_name,campaign_id,campaign_name,form_id,platform,is_organic"
  );
  url.searchParams.set("access_token", params.pageAccessToken);
  return metaGraphJson<MetaLeadgenDetailResponse>(url.toString());
}

/**
 * Fetches the dealership Page's active Meta Lead Ad forms for manual catch-up sync.
 */
export async function fetchMetaPageLeadForms(params: {
  pageId: string;
  pageAccessToken: string;
}): Promise<MetaLeadgenFormSummary[]> {
  const url = new URL(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/leadgen_forms`
  );
  url.searchParams.set("fields", "id,name,status,leads_count");
  url.searchParams.set("limit", "20");
  url.searchParams.set("access_token", params.pageAccessToken);

  const data = await metaGraphJson<{
    data?: Array<{
      id: string;
      name?: string;
      status?: string;
      leads_count?: number;
    }>;
  }>(url.toString());

  return (data.data || []).map((f) => ({
    id: String(f.id),
    name: String(f.name || "Meta Lead Form"),
    status: f.status,
    leadsCount: typeof f.leads_count === "number" ? f.leads_count : 0,
  }));
}

/**
 * Updates a dealership's connected Facebook Page webhook subscriptions cleanly,
 * preserving active fields (`leadgen` and/or `messages`) so enabling one never removes the other.
 */
export async function syncPageSubscribedWebhookFields(params: {
  pageId: string;
  pageAccessToken: string;
  leadAdsEnabled: boolean;
  messagingEnabled: boolean;
}): Promise<{ success: boolean }> {
  const fields: string[] = [];
  if (params.leadAdsEnabled) fields.push("leadgen");
  if (params.messagingEnabled) {
    fields.push("messages", "messaging_postbacks");
  }

  if (fields.length === 0) {
    const url = new URL(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/subscribed_apps`
    );
    url.searchParams.set("access_token", params.pageAccessToken);
    await metaGraphJson<{ success?: boolean }>(url.toString(), { method: "DELETE" });
    return { success: true };
  }

  const body = new URLSearchParams({
    subscribed_fields: fields.join(","),
    access_token: params.pageAccessToken,
  });

  await metaGraphJson<{ success?: boolean }>(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.pageId)}/subscribed_apps`,
    { method: "POST", body }
  );
  return { success: true };
}

/**
 * Best-effort profile lookup for a Messenger PSID or Instagram IGSID so new CRM leads
 * show the buyer's real name and Instagram handle instead of a raw numeric ID.
 */
export async function fetchMetaParticipantProfile(params: {
  platform: "messenger" | "instagram";
  participantId: string;
  pageAccessToken: string;
}): Promise<MetaParticipantProfile> {
  try {
    const url = new URL(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.participantId)}`
    );
    url.searchParams.set(
      "fields",
      params.platform === "instagram" ? "name,username" : "first_name,last_name,name"
    );
    url.searchParams.set("access_token", params.pageAccessToken);

    const data = await metaGraphJson<{
      name?: string;
      first_name?: string;
      last_name?: string;
      username?: string;
    }>(url.toString());

    const fullName =
      (typeof data.name === "string" && data.name.trim()) ||
      [data.first_name, data.last_name].filter(Boolean).join(" ").trim() ||
      null;
    const username =
      typeof data.username === "string" && data.username.trim()
        ? data.username.trim()
        : null;

    return { name: fullName, username };
  } catch {
    return { name: null, username: null };
  }
}

/**
 * Sends a direct message reply via Meta Send API (Facebook Messenger or Instagram Direct).
 */
export async function sendMetaDirectMessage(params: {
  platform: "messenger" | "instagram";
  businessAccountId: string;
  recipientId: string;
  pageAccessToken: string;
  text?: string;
  attachment?: { type: "image" | "file"; payload: { url: string; is_reusable: boolean } } | null;
}): Promise<{ messageId: string }> {
  const endpointId =
    params.platform === "instagram" ? params.businessAccountId : params.businessAccountId;

  const messagePayload: Record<string, unknown> = {};
  if (params.attachment) {
    messagePayload.attachment = params.attachment;
  } else if (params.text?.trim()) {
    messagePayload.text = params.text.trim();
  } else {
    throw new Error("Message text or attachment is required.");
  }

  const body: Record<string, unknown> = {
    recipient: { id: params.recipientId },
    message: messagePayload,
  };
  if (params.platform === "messenger") {
    body.messaging_type = "RESPONSE";
  }

  const url = new URL(`${META_GRAPH_BASE}/${encodeURIComponent(endpointId)}/messages`);
  url.searchParams.set("access_token", params.pageAccessToken);

  const data = await metaGraphJson<{ message_id?: string; recipient_id?: string }>(
    url.toString(),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  return { messageId: String(data.message_id || `meta_${Date.now()}`) };
}

/**
 * Fetches recent lead submissions for a specific Meta Lead Ad form.
 */
export async function fetchMetaFormRecentLeads(params: {
  formId: string;
  pageAccessToken: string;
  limit?: number;
}): Promise<MetaLeadgenDetailResponse[]> {
  const url = new URL(`${META_GRAPH_BASE}/${encodeURIComponent(params.formId)}/leads`);
  url.searchParams.set(
    "fields",
    "id,created_time,field_data,ad_id,ad_name,adset_name,campaign_id,campaign_name,form_id,platform,is_organic"
  );
  url.searchParams.set("limit", String(Math.min(50, Math.max(1, params.limit || 25))));
  url.searchParams.set("access_token", params.pageAccessToken);

  const data = await metaGraphJson<{ data?: MetaLeadgenDetailResponse[] }>(
    url.toString()
  );
  return data.data || [];
}
