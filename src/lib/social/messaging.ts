import type { ChatAttachment } from "@/lib/crm/attachments";

export type MetaDmPlatform = "messenger" | "instagram";

export const META_MESSAGING_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface MetaIncomingDmEvent {
  platform: MetaDmPlatform;
  /** Connected FB Page ID (for messenger) or IG Business Account ID (for instagram) */
  businessAccountId: string;
  /** Buyer's PSID (messenger) or IGSID (instagram) */
  participantId: string;
  /** Unique Meta message ID (`mid`) used for webhook retry deduplication */
  messageId: string;
  text: string;
  attachments: ChatAttachment[];
  timestampMs: number;
}

interface RawMetaMessagingAttachment {
  type?: unknown;
  payload?: {
    url?: unknown;
    title?: unknown;
  };
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  return /^https:\/\//i.test(trimmed) || /^http:\/\//i.test(trimmed);
}

function mapRawAttachment(
  att: RawMetaMessagingAttachment,
  index: number
): ChatAttachment | null {
  if (!isSafeHttpsUrl(att?.payload?.url)) return null;
  const url = att.payload.url.trim();
  const rawType = typeof att.type === "string" ? att.type.toLowerCase() : "file";
  const isImage = rawType === "image" || rawType === "sticker";
  const fallbackName = isImage
    ? `Photo ${index + 1}.jpg`
    : typeof att.payload?.title === "string" && att.payload.title.trim()
    ? att.payload.title.trim().slice(0, 80)
    : `Attachment ${index + 1}`;

  return {
    name: fallbackName,
    url,
    contentType: isImage
      ? "image/jpeg"
      : rawType === "video"
      ? "video/mp4"
      : rawType === "audio"
      ? "audio/mpeg"
      : "application/octet-stream",
    sizeBytes: 0,
    key: `meta/${rawType}/${index}`,
  };
}

/**
 * Extracts normalized inbound Messenger (`object: "page"`) and Instagram DM
 * (`object: "instagram"`) events from a Meta webhook POST payload.
 *
 * Automatically ignores:
 * - Outbound echo messages (`message.is_echo === true`)
 * - Read receipts / delivery confirmations / typing indicators
 * - Duplicate message IDs (`mid`) within the same webhook batch
 */
export function extractMetaMessagingEvents(payload: unknown): MetaIncomingDmEvent[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as {
    object?: unknown;
    entry?: Array<{
      id?: unknown;
      messaging?: Array<{
        sender?: { id?: unknown };
        recipient?: { id?: unknown };
        timestamp?: unknown;
        message?: {
          mid?: unknown;
          text?: unknown;
          is_echo?: unknown;
          is_deleted?: unknown;
          attachments?: RawMetaMessagingAttachment[];
        };
      }>;
    }>;
  };

  if (root.object !== "page" && root.object !== "instagram") return [];
  if (!Array.isArray(root.entry)) return [];

  const platform: MetaDmPlatform = root.object === "instagram" ? "instagram" : "messenger";
  const events: MetaIncomingDmEvent[] = [];
  const seenMids = new Set<string>();

  for (const entry of root.entry) {
    const entryAccountId = entry?.id ? String(entry.id).trim() : "";
    if (!Array.isArray(entry?.messaging)) continue;

    for (const item of entry.messaging) {
      const msg = item?.message;
      if (!msg || msg.is_echo === true || msg.is_deleted === true) continue;

      const mid = msg.mid ? String(msg.mid).trim() : "";
      const senderId = item?.sender?.id ? String(item.sender.id).trim() : "";
      const recipientId = item?.recipient?.id ? String(item.recipient.id).trim() : "";
      const businessAccountId = entryAccountId || recipientId;

      if (!mid || !senderId || !businessAccountId) continue;
      // Defensive guard: ignore if sender equals our own business Page/IG ID
      if (senderId === businessAccountId) continue;
      if (seenMids.has(mid)) continue;

      const text = typeof msg.text === "string" ? msg.text.trim() : "";
      const rawAttachments = Array.isArray(msg.attachments) ? msg.attachments : [];
      const attachments: ChatAttachment[] = [];
      rawAttachments.forEach((att, idx) => {
        const mapped = mapRawAttachment(att, idx);
        if (mapped) attachments.push(mapped);
      });

      if (!text && attachments.length === 0) continue;

      seenMids.add(mid);
      const ts =
        typeof item.timestamp === "number" && Number.isFinite(item.timestamp)
          ? item.timestamp
          : Date.now();

      events.push({
        platform,
        businessAccountId,
        participantId: senderId,
        messageId: mid,
        text,
        attachments,
        timestampMs: ts,
      });
    }
  }

  return events;
}

/**
 * Checks whether the buyer sent a message within Meta's standard 24-hour customer service window.
 */
export function isWithinMeta24HourWindow(
  lastInboundAtIso: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastInboundAtIso) return false;
  const lastMs = new Date(lastInboundAtIso).getTime();
  if (Number.isNaN(lastMs)) return false;
  return nowMs - lastMs <= META_MESSAGING_WINDOW_MS;
}

/**
 * Builds a concise preview string for conversation lists and notifications.
 */
export function buildMetaDmPreview(
  text: string,
  attachments: ChatAttachment[] = []
): string {
  const clean = text.trim();
  if (clean) {
    return clean.length > 140 ? `${clean.slice(0, 137)}...` : clean;
  }
  if (attachments.length === 1) {
    return `[Attachment: ${attachments[0].name}]`;
  }
  if (attachments.length > 1) {
    return `[${attachments.length} attachments]`;
  }
  return "New message";
}

/**
 * Maps a Carfire uploaded chat attachment into a Meta Send API attachment payload.
 */
export function mapChatAttachmentToMetaPayload(
  attachment: Pick<ChatAttachment, "url" | "contentType">
): { type: "image" | "file"; payload: { url: string; is_reusable: boolean } } | null {
  if (!isSafeHttpsUrl(attachment.url)) return null;
  const isImage = attachment.contentType.toLowerCase().startsWith("image/");
  return {
    type: isImage ? "image" : "file",
    payload: {
      url: attachment.url,
      is_reusable: false,
    },
  };
}
