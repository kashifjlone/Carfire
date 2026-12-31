import crypto from "crypto";

function getRealtimeChannelSecret(): string {
  return (
    process.env.REALTIME_CHANNEL_SECRET ||
    process.env.SOCIAL_TOKEN_ENCRYPTION_KEY ||
    process.env.LIVE_CHAT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "carfire-dev-realtime-channel-secret"
  );
}

function hmacTopic(scope: "dealer" | "buyer", value: string): string {
  const digest = crypto
    .createHmac("sha256", getRealtimeChannelSecret())
    .update(`${scope}:${value}`)
    .digest("hex")
    .slice(0, 24);
  return `${scope}_${digest}`;
}

/**
 * Returns true when a real (non-mock) Supabase project URL and key are configured
 * for Realtime Broadcast.
 */
export function isRealtimeServerConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return Boolean(
    url &&
      !url.includes("mock-project") &&
      serviceKey &&
      !serviceKey.includes("mock")
  );
}

/**
 * Derives an unguessable, tenant-scoped Supabase Realtime Broadcast topic for
 * authenticated CRM staff of a dealership. Contains zero PII or raw UUIDs.
 */
export function deriveDealerRealtimeTopic(dealershipId: string): string {
  const clean = dealershipId.trim();
  if (!clean) return "";
  return hmacTopic("dealer", clean);
}

/**
 * Derives an unguessable Supabase Realtime Broadcast topic scoped strictly to
 * one `(dealershipId, leadId)` storefront Live Chat / Live Voice session.
 */
export function deriveBuyerRealtimeTopic(
  dealershipId: string,
  leadId: string
): string {
  const d = dealershipId.trim();
  const l = leadId.trim();
  if (!d || !l) return "";
  return hmacTopic("buyer", `${d}:${l}`);
}
