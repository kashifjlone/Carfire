import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getMetaAppCredentials } from "@/lib/social/meta-graph";

export type MetaAppSource = "meta_social" | "whatsapp";
export type MetaDeletionStatus = "completed" | "pending" | "no_match";
export type MetaDeletionLogSource = MetaAppSource | "deauthorize";

export interface MetaSignedRequestSecretCandidate {
  appSource: MetaAppSource;
  secret: string;
}

export interface VerifiedMetaSignedRequest {
  valid: true;
  userId: string;
  appSource: MetaAppSource;
  issuedAt: number | null;
}

export interface RejectedMetaSignedRequest {
  valid: false;
  error: string;
}

export interface MetaDeletionStatusRecord {
  confirmationCode: string;
  appSource: MetaDeletionLogSource;
  status: MetaDeletionStatus;
  connectionsDisconnected: number;
  requestedAt: string;
  completedAt: string | null;
}

interface StoredDeletionRecord extends MetaDeletionStatusRecord {
  metaUserHash: string;
}

const CONFIRMATION_CODE_REGEX = /^cfdel_[0-9a-f]{16,32}$/i;
const SAFE_HOST_REGEX = /^[a-z0-9.-]+(?::[0-9]{1,5})?$/i;

// Bounded in-memory fallback (dev/test or before migration 20270101000002 is applied)
const memoryDeletionLog = new Map<string, StoredDeletionRecord>();
const MEMORY_LOG_MAX = 200;

function decodeBase64Url(input: string): Buffer | null {
  if (!input || !/^[A-Za-z0-9_-]+=*$/.test(input)) return null;
  try {
    return Buffer.from(input, "base64url");
  } catch {
    return null;
  }
}

/**
 * Returns configured Meta App Secrets across both Carfire apps (`Carfire` & `Carfire WA`).
 */
export function getConfiguredMetaSignedRequestSecrets(): MetaSignedRequestSecretCandidate[] {
  const candidates: MetaSignedRequestSecretCandidate[] = [];
  const { appSecret } = getMetaAppCredentials();
  const whatsappSecret = process.env.META_WHATSAPP_APP_SECRET?.trim() || "";

  if (appSecret) {
    candidates.push({ appSource: "meta_social", secret: appSecret });
  }
  if (whatsappSecret) {
    candidates.push({ appSource: "whatsapp", secret: whatsappSecret });
  }
  return candidates;
}

/**
 * Verifies a Meta `signed_request` parameter (`<base64url_sig>.<base64url_json>`)
 * per Meta Platform documentation using constant-time HMAC-SHA256 verification.
 *
 * Supports dual app secrets (`META_APP_SECRET` and `META_WHATSAPP_APP_SECRET`).
 */
export function parseAndVerifyMetaSignedRequest(params: {
  signedRequest: string | null | undefined;
  secrets: MetaSignedRequestSecretCandidate[];
}): VerifiedMetaSignedRequest | RejectedMetaSignedRequest {
  const raw = params.signedRequest?.trim() || "";
  if (!raw) {
    return { valid: false, error: "Missing signed_request parameter." };
  }

  if (params.secrets.length === 0) {
    return { valid: false, error: "Meta app secret is not configured." };
  }

  const parts = raw.split(".");
  if (parts.length !== 2) {
    return { valid: false, error: "Malformed signed_request format." };
  }

  const [encodedSig, encodedPayload] = parts;
  if (!encodedSig || !encodedPayload) {
    return { valid: false, error: "Incomplete signed_request payload." };
  }

  const providedSig = decodeBase64Url(encodedSig);
  const payloadBuf = decodeBase64Url(encodedPayload);
  if (!providedSig || !payloadBuf || providedSig.length !== 32) {
    return { valid: false, error: "Invalid base64url encoding in signed_request." };
  }

  let matchedSource: MetaAppSource | null = null;
  for (const candidate of params.secrets) {
    if (!candidate.secret) continue;
    const expectedSig = createHmac("sha256", candidate.secret)
      .update(encodedPayload, "utf8")
      .digest();
    if (
      expectedSig.length === providedSig.length &&
      timingSafeEqual(expectedSig, providedSig)
    ) {
      matchedSource = candidate.appSource;
      break;
    }
  }

  if (!matchedSource) {
    return { valid: false, error: "Invalid signed_request signature." };
  }

  let parsed: {
    algorithm?: unknown;
    user_id?: unknown;
    issued_at?: unknown;
  };
  try {
    parsed = JSON.parse(payloadBuf.toString("utf8")) as {
      algorithm?: unknown;
      user_id?: unknown;
      issued_at?: unknown;
    };
  } catch {
    return { valid: false, error: "Invalid JSON inside signed_request payload." };
  }

  if (
    typeof parsed.algorithm !== "string" ||
    parsed.algorithm.toUpperCase() !== "HMAC-SHA256"
  ) {
    return { valid: false, error: "Unsupported signed_request algorithm." };
  }

  const userId = typeof parsed.user_id === "string" ? parsed.user_id.trim() : "";
  if (!userId || userId.length > 64 || !/^[A-Za-z0-9_-]+$/.test(userId)) {
    return { valid: false, error: "Missing or invalid user_id in signed_request." };
  }

  const issuedAt =
    typeof parsed.issued_at === "number" && Number.isFinite(parsed.issued_at)
      ? parsed.issued_at
      : null;

  return {
    valid: true,
    userId,
    appSource: matchedSource,
    issuedAt,
  };
}

/**
 * Computes a one-way SHA-256 hex hash of a Meta `user_id` so raw IDs are never stored
 * inside deletion audit logs.
 */
export function hashMetaUserId(userId: string): string {
  return createHash("sha256").update(`meta_user:${userId.trim()}`, "utf8").digest("hex");
}

/**
 * Generates an opaque, non-PII confirmation code required by Meta Data Deletion Callback.
 */
export function generateDeletionConfirmationCode(
  userId: string,
  nowMs: number = Date.now()
): string {
  const nonce = randomBytes(8).toString("hex");
  const digest = createHash("sha256")
    .update(`${userId}:${nowMs}:${nonce}`, "utf8")
    .digest("hex")
    .slice(0, 16);
  return `cfdel_${digest}`;
}

/**
 * Validates that a confirmation code matches our opaque `cfdel_<hex>` format.
 */
export function isValidConfirmationCode(code: string | null | undefined): boolean {
  if (!code || typeof code !== "string") return false;
  return CONFIRMATION_CODE_REGEX.test(code.trim());
}

/**
 * Resolves a safe public origin for building Meta Data Deletion status URLs without
 * trusting arbitrary malformed `Host` / `X-Forwarded-Host` values.
 */
export function resolveSafePublicOrigin(request: Request): string {
  const fallback = "https://carfire.co.uk";
  try {
    const url = new URL(request.url);
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      ?.toLowerCase();

    if (forwardedHost && SAFE_HOST_REGEX.test(forwardedHost)) {
      const proto =
        forwardedProto === "http" || forwardedProto === "https"
          ? forwardedProto
          : forwardedHost.includes("localhost")
          ? "http"
          : "https";
      return `${proto}://${forwardedHost}`;
    }

    if (url.host && SAFE_HOST_REGEX.test(url.host)) {
      return url.origin;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function storeInMemory(record: StoredDeletionRecord): void {
  if (memoryDeletionLog.size >= MEMORY_LOG_MAX) {
    const oldestKey = memoryDeletionLog.keys().next().value;
    if (oldestKey) memoryDeletionLog.delete(oldestKey);
  }
  memoryDeletionLog.set(record.confirmationCode.toLowerCase(), record);
}

/**
 * Executes a verified Meta User Data Deletion or Deauthorize request:
 * - Revokes & disconnects any `social_connections` rows linked to `meta_user_id`
 *   (clears OAuth token material, disables Lead Ads, Messaging & Auto-Post, nulls `meta_user_id`)
 * - Never touches unrelated dealerships or AU statutory motor-dealer dealings records
 * - Persists a non-PII confirmation status record for `/data-deletion?code=...`
 */
export async function processMetaDataDeletionRequest(params: {
  userId: string;
  appSource: MetaAppSource;
  isDeauthorize?: boolean;
  publicOrigin: string;
}): Promise<{
  url: string;
  confirmationCode: string;
  status: MetaDeletionStatus;
  connectionsDisconnected: number;
}> {
  const nowIso = new Date().toISOString();
  const confirmationCode = generateDeletionConfirmationCode(params.userId);
  const metaUserHash = hashMetaUserId(params.userId);
  const logSource: MetaDeletionLogSource = params.isDeauthorize
    ? "deauthorize"
    : params.appSource;
  const statusUrl = `${params.publicOrigin.replace(/\/$/, "")}/data-deletion?code=${encodeURIComponent(confirmationCode)}`;

  let connectionsDisconnected = 0;
  let matchedDealershipId: string | null = null;
  let status: MetaDeletionStatus = "no_match";

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    // 1. Disconnect any Meta social connections linked to this authorizing Meta user_id
    try {
      const { data: matchedRows, error: lookupError } = await admin
        .from("social_connections")
        .select("id, dealership_id")
        .eq("provider", "meta")
        .eq("meta_user_id", params.userId)
        .neq("status", "disconnected");

      if (!lookupError && Array.isArray(matchedRows) && matchedRows.length > 0) {
        matchedDealershipId =
          typeof matchedRows[0]?.dealership_id === "string"
            ? matchedRows[0].dealership_id
            : null;

        for (const row of matchedRows) {
          const { error: updateError } = await admin
            .from("social_connections")
            .update({
              status: "disconnected",
              access_token_encrypted: "revoked_by_meta_callback",
              meta_user_id: null,
              auto_post_on_publish: false,
              lead_ads_enabled: false,
              messaging_enabled: false,
              updated_at: nowIso,
            })
            .eq("id", row.id)
            .eq("dealership_id", row.dealership_id);

          if (!updateError) {
            connectionsDisconnected += 1;

            try {
              await admin.from("audit_logs").insert({
                dealership_id: row.dealership_id,
                actor_id: null,
                action: params.isDeauthorize
                  ? "social_meta_deauthorized"
                  : "social_meta_data_deletion_completed",
                resource_type: "social_connections",
                resource_id: String(row.id),
                metadata: {
                  confirmation_code: confirmationCode,
                  app_source: logSource,
                },
              });
            } catch {
              // Non-blocking audit log
            }
          }
        }
      }
      status = connectionsDisconnected > 0 ? "completed" : "no_match";
    } catch (err) {
      console.error("[Meta Data Deletion] Connection lookup/revoke error:", err);
      status = "no_match";
    }

    // 2. Persist non-PII confirmation record
    try {
      const { error: insertError } = await admin
        .from("meta_data_deletion_requests")
        .insert({
          confirmation_code: confirmationCode,
          app_source: logSource,
          meta_user_hash: metaUserHash,
          dealership_id: matchedDealershipId,
          status,
          connections_disconnected: connectionsDisconnected,
          requested_at: nowIso,
          completed_at: nowIso,
        });

      if (insertError) {
        // Fallback when migration 20270101000002 is not yet applied
        storeInMemory({
          confirmationCode,
          appSource: logSource,
          metaUserHash,
          status,
          connectionsDisconnected,
          requestedAt: nowIso,
          completedAt: nowIso,
        });
      }
    } catch {
      storeInMemory({
        confirmationCode,
        appSource: logSource,
        metaUserHash,
        status,
        connectionsDisconnected,
        requestedAt: nowIso,
        completedAt: nowIso,
      });
    }
  } else {
    storeInMemory({
      confirmationCode,
      appSource: logSource,
      metaUserHash,
      status,
      connectionsDisconnected,
      requestedAt: nowIso,
      completedAt: nowIso,
    });
  }

  return {
    url: statusUrl,
    confirmationCode,
    status,
    connectionsDisconnected,
  };
}

/**
 * Retrieves non-PII status for a Meta Data Deletion confirmation code.
 * Safe to call from the public `/data-deletion` Server Component.
 */
export async function getMetaDataDeletionStatus(
  code: string | null | undefined
): Promise<MetaDeletionStatusRecord | null> {
  const cleanCode = code?.trim() || "";
  if (!isValidConfirmationCode(cleanCode)) return null;

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("meta_data_deletion_requests")
        .select(
          "confirmation_code, app_source, status, connections_disconnected, requested_at, completed_at"
        )
        .eq("confirmation_code", cleanCode)
        .maybeSingle();

      if (!error && data) {
        return {
          confirmationCode: String(data.confirmation_code),
          appSource:
            data.app_source === "whatsapp" || data.app_source === "deauthorize"
              ? data.app_source
              : "meta_social",
          status:
            data.status === "completed" || data.status === "pending"
              ? data.status
              : "no_match",
          connectionsDisconnected: Number(data.connections_disconnected || 0),
          requestedAt: String(data.requested_at),
          completedAt:
            typeof data.completed_at === "string" ? data.completed_at : null,
        };
      }
    } catch {
      // Fall through to in-memory lookup
    }
  }

  const fallback = memoryDeletionLog.get(cleanCode.toLowerCase());
  if (!fallback) return null;

  return {
    confirmationCode: fallback.confirmationCode,
    appSource: fallback.appSource,
    status: fallback.status,
    connectionsDisconnected: fallback.connectionsDisconnected,
    requestedAt: fallback.requestedAt,
    completedAt: fallback.completedAt,
  };
}

/**
 * Test helper to clear the in-memory deletion log between Vitest runs.
 */
export function _resetMemoryDeletionLogForTests(): void {
  memoryDeletionLog.clear();
}
