import { createHmac, timingSafeEqual } from "crypto";
import { formatChatTimestamp } from "@/lib/crm/omnichannel";
import { extractChatAttachments, type ChatAttachment } from "@/lib/crm/attachments";

export interface LiveChatSessionPayload {
  dealershipId: string;
  leadId: string;
  buyerName: string;
  exp: number;
}

export interface LiveChatBubble {
  id: string;
  direction: "inbound" | "outbound";
  senderName: string;
  body: string;
  attachments?: ChatAttachment[];
  createdAt: string;
  timestampLabel: string;
}

const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSigningSecret(): string {
  return (
    process.env.LIVE_CHAT_TOKEN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "carfire-dev-live-chat-secret-do-not-use-in-prod"
  );
}

/**
 * Issues a tamper-proof HMAC-SHA256 session token bound to a single (dealershipId, leadId)
 * so storefront buyers can poll & send messages ONLY for their own live chat thread.
 */
export function signLiveChatToken(
  payload: Omit<LiveChatSessionPayload, "exp">,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): string {
  const fullPayload: LiveChatSessionPayload = {
    dealershipId: payload.dealershipId,
    leadId: payload.leadId,
    buyerName: payload.buyerName,
    exp: Date.now() + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

/**
 * Verifies a storefront live-chat session token with constant-time signature comparison.
 * Returns null if missing, malformed, tampered, or expired.
 */
export function verifyLiveChatToken(
  token: string | null | undefined
): LiveChatSessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<LiveChatSessionPayload>;

    if (
      !parsed ||
      typeof parsed.dealershipId !== "string" ||
      typeof parsed.leadId !== "string" ||
      typeof parsed.buyerName !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Date.now()) {
      return null;
    }

    return {
      dealershipId: parsed.dealershipId,
      leadId: parsed.leadId,
      buyerName: parsed.buyerName,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Strictly projects ONLY `channel === "web_chat"` rows from `lead_activities`
 * into public buyer-safe chat bubbles. Internal notes, SMS, calls, and emails are NEVER exposed.
 */
export function mapActivitiesToPublicLiveChat(
  rows: Array<{
    id: string;
    details: Record<string, unknown> | null;
    created_at: string;
  }>,
  fallbackDealerName = "Dealership Team"
): LiveChatBubble[] {
  const bubbles: LiveChatBubble[] = [];

  for (const row of rows) {
    const details = row.details || {};
    if (details.channel !== "web_chat") continue;

    const body = String(details.body || "").trim();
    const attachments = extractChatAttachments(details.attachments);
    if (!body && attachments.length === 0) continue;

    const direction = details.direction === "outbound" ? "outbound" : "inbound";
    const senderName =
      typeof details.senderName === "string" && details.senderName.trim()
        ? details.senderName.trim()
        : direction === "outbound"
        ? fallbackDealerName
        : "You";

    bubbles.push({
      id: String(row.id),
      direction,
      senderName,
      body,
      ...(attachments.length > 0 ? { attachments } : {}),
      createdAt: String(row.created_at),
      timestampLabel: formatChatTimestamp(String(row.created_at)),
    });
  }

  return bubbles.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
    return ta - tb;
  });
}
