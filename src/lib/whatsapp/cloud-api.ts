import { META_GRAPH_BASE } from "@/lib/social/meta-graph";
import type { ChatAttachment } from "@/lib/crm/attachments";

export const WHATSAPP_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface WhatsAppMediaDescriptor {
  id: string;
  mimeType: string;
  filename: string;
  isImage: boolean;
}

export interface WhatsAppIncomingMessageEvent {
  phoneNumberId: string;
  wabaId: string | null;
  messageId: string;
  fromPhone: string;
  profileName: string | null;
  text: string;
  media: WhatsAppMediaDescriptor[];
  timestampMs: number;
  messageType: string;
}

export interface WhatsAppStatusEvent {
  phoneNumberId: string;
  messageId: string;
  recipientId: string;
  status: "sent" | "delivered" | "read" | "failed";
  errorMessage: string | null;
  timestampMs: number;
}

export interface WhatsAppPhoneProfile {
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
}

/**
 * Normalizes an Australian or international phone number into digits-only E.164
 * required by Meta WhatsApp Cloud API (`to` field), e.g. `0412 345 678` -> `61412345678`.
 */
export function normalizeWhatsAppRecipientPhone(
  rawPhone: string | null | undefined
): string | null {
  if (!rawPhone || typeof rawPhone !== "string") return null;
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 16) return null;

  // AU mobile/landline starting with 0 (e.g. 0412345678 -> 61412345678)
  if (digits.startsWith("0") && digits.length >= 9 && digits.length <= 10) {
    return `61${digits.slice(1)}`;
  }

  // Already international format (e.g. 61412345678, 447700900077)
  if (digits.startsWith("00") && digits.length > 10) {
    return digits.slice(2);
  }

  return digits;
}

/**
 * Formats a WhatsApp digits-only ID (e.g. `61412345678`) into a clean display number (`+61412345678`).
 */
export function formatWhatsAppDisplayPhone(rawPhone: string | null | undefined): string {
  const digits = (rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  return `+${digits}`;
}

/**
 * Checks whether the buyer sent a WhatsApp message inside Meta's 24-hour customer service window.
 */
export function isWithinWhatsApp24HourWindow(
  lastInboundAtIso: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastInboundAtIso) return false;
  const lastMs = new Date(lastInboundAtIso).getTime();
  if (Number.isNaN(lastMs)) return false;
  return nowMs - lastMs <= WHATSAPP_SERVICE_WINDOW_MS;
}

/**
 * Checks whether a WhatsApp media ID is a safe numeric Graph API identifier.
 */
export function isValidWhatsAppMediaId(mediaId: string | null | undefined): boolean {
  if (!mediaId || typeof mediaId !== "string") return false;
  return /^\d{6,40}$/.test(mediaId.trim());
}

/**
 * Maps inbound WhatsApp media descriptors into Carfire `ChatAttachment[]` objects
 * backed by our authenticated tenant-scoped proxy `/api/admin/whatsapp/media/{mediaId}`.
 */
export function mapWhatsAppMediaToAttachments(
  mediaList: WhatsAppMediaDescriptor[]
): ChatAttachment[] {
  return mediaList
    .filter((m) => isValidWhatsAppMediaId(m.id))
    .map((m) => ({
      name: m.filename,
      url: `/api/admin/whatsapp/media/${encodeURIComponent(m.id)}`,
      contentType: m.mimeType || "application/octet-stream",
      sizeBytes: 0,
      key: `wa_media/${m.id}`,
    }));
}

/**
 * Builds a concise preview string for conversation lists and CRM alerts.
 */
export function buildWhatsAppPreview(
  text: string,
  attachments: Pick<ChatAttachment, "name">[] = []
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
  return "New WhatsApp message";
}

function guessFilenameFromMime(mimeType: string, prefix: string, explicit?: unknown): string {
  if (typeof explicit === "string" && explicit.trim()) {
    return explicit.trim().slice(0, 80);
  }
  const lower = mimeType.toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return `${prefix}.jpg`;
  if (lower.includes("png")) return `${prefix}.png`;
  if (lower.includes("webp")) return `${prefix}.webp`;
  if (lower.includes("pdf")) return `${prefix}.pdf`;
  if (lower.includes("mp4")) return `${prefix}.mp4`;
  if (lower.includes("ogg")) return `${prefix}.ogg`;
  if (lower.includes("mpeg") || lower.includes("mp3")) return `${prefix}.mp3`;
  return prefix;
}

function parseTimestampMs(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 10_000_000_000 ? raw * 1000 : raw;
  }
  if (typeof raw === "string" && /^\d+$/.test(raw.trim())) {
    const n = Number(raw.trim());
    return n < 10_000_000_000 ? n * 1000 : n;
  }
  return Date.now();
}

/**
 * Extracts normalized inbound messages & delivery statuses from a Meta
 * WhatsApp Business Cloud API webhook POST payload (`object: "whatsapp_business_account"`).
 */
export function extractWhatsAppWebhookEvents(payload: unknown): {
  messages: WhatsAppIncomingMessageEvent[];
  statuses: WhatsAppStatusEvent[];
} {
  const messages: WhatsAppIncomingMessageEvent[] = [];
  const statuses: WhatsAppStatusEvent[] = [];

  if (!payload || typeof payload !== "object") {
    return { messages, statuses };
  }

  const root = payload as {
    object?: unknown;
    entry?: Array<{
      id?: unknown;
      changes?: Array<{
        field?: unknown;
        value?: {
          messaging_product?: unknown;
          metadata?: {
            phone_number_id?: unknown;
            display_phone_number?: unknown;
          };
          contacts?: Array<{
            wa_id?: unknown;
            profile?: { name?: unknown };
          }>;
          messages?: Array<Record<string, unknown>>;
          statuses?: Array<{
            id?: unknown;
            recipient_id?: unknown;
            status?: unknown;
            timestamp?: unknown;
            errors?: Array<{ title?: unknown; message?: unknown }>;
          }>;
        };
      }>;
    }>;
  };

  if (root.object !== "whatsapp_business_account" || !Array.isArray(root.entry)) {
    return { messages, statuses };
  }

  const seenMessageIds = new Set<string>();

  for (const entry of root.entry) {
    const wabaId = entry?.id ? String(entry.id).trim() : null;
    if (!Array.isArray(entry?.changes)) continue;

    for (const change of entry.changes) {
      if (change?.field !== "messages" || !change.value) continue;
      const value = change.value;
      const phoneNumberId = value.metadata?.phone_number_id
        ? String(value.metadata.phone_number_id).trim()
        : "";
      if (!phoneNumberId) continue;

      const nameByWaId = new Map<string, string>();
      if (Array.isArray(value.contacts)) {
        for (const c of value.contacts) {
          const waId = c?.wa_id ? String(c.wa_id).replace(/\D/g, "") : "";
          const name =
            typeof c?.profile?.name === "string" ? c.profile.name.trim() : "";
          if (waId && name) nameByWaId.set(waId, name);
        }
      }

      if (Array.isArray(value.messages)) {
        for (const msg of value.messages) {
          const messageId = msg?.id ? String(msg.id).trim() : "";
          const fromPhone = msg?.from ? String(msg.from).replace(/\D/g, "") : "";
          if (!messageId || !fromPhone || seenMessageIds.has(messageId)) continue;

          const messageType =
            typeof msg.type === "string" ? msg.type.toLowerCase() : "unknown";
          const timestampMs = parseTimestampMs(msg.timestamp);
          let text = "";
          const media: WhatsAppMediaDescriptor[] = [];

          if (messageType === "text") {
            const textObj = msg.text as { body?: unknown } | undefined;
            text = typeof textObj?.body === "string" ? textObj.body.trim() : "";
          } else if (messageType === "image" || messageType === "sticker") {
            const imgObj = msg[messageType] as
              | { id?: unknown; mime_type?: unknown; caption?: unknown }
              | undefined;
            if (typeof imgObj?.caption === "string") text = imgObj.caption.trim();
            if (imgObj?.id && isValidWhatsAppMediaId(String(imgObj.id))) {
              const mime =
                typeof imgObj.mime_type === "string"
                  ? imgObj.mime_type
                  : "image/jpeg";
              media.push({
                id: String(imgObj.id),
                mimeType: mime,
                filename: guessFilenameFromMime(mime, "WhatsApp Photo"),
                isImage: true,
              });
            }
          } else if (messageType === "document") {
            const docObj = msg.document as
              | {
                  id?: unknown;
                  mime_type?: unknown;
                  filename?: unknown;
                  caption?: unknown;
                }
              | undefined;
            if (typeof docObj?.caption === "string") text = docObj.caption.trim();
            if (docObj?.id && isValidWhatsAppMediaId(String(docObj.id))) {
              const mime =
                typeof docObj.mime_type === "string"
                  ? docObj.mime_type
                  : "application/pdf";
              media.push({
                id: String(docObj.id),
                mimeType: mime,
                filename: guessFilenameFromMime(
                  mime,
                  "WhatsApp Document",
                  docObj.filename
                ),
                isImage: mime.toLowerCase().startsWith("image/"),
              });
            }
          } else if (messageType === "video" || messageType === "audio") {
            const mObj = msg[messageType] as
              | { id?: unknown; mime_type?: unknown; caption?: unknown }
              | undefined;
            if (typeof mObj?.caption === "string") text = mObj.caption.trim();
            if (mObj?.id && isValidWhatsAppMediaId(String(mObj.id))) {
              const mime =
                typeof mObj.mime_type === "string"
                  ? mObj.mime_type
                  : messageType === "video"
                  ? "video/mp4"
                  : "audio/ogg";
              media.push({
                id: String(mObj.id),
                mimeType: mime,
                filename: guessFilenameFromMime(
                  mime,
                  messageType === "video" ? "WhatsApp Video" : "Voice Note"
                ),
                isImage: false,
              });
            }
          } else if (messageType === "button") {
            const btnObj = msg.button as { text?: unknown } | undefined;
            text = typeof btnObj?.text === "string" ? btnObj.text.trim() : "";
          } else if (messageType === "interactive") {
            const intObj = msg.interactive as
              | {
                  button_reply?: { title?: unknown };
                  list_reply?: { title?: unknown };
                }
              | undefined;
            text = String(
              intObj?.button_reply?.title || intObj?.list_reply?.title || ""
            ).trim();
          } else if (messageType === "location") {
            const locObj = msg.location as
              | { name?: unknown; address?: unknown; latitude?: unknown; longitude?: unknown }
              | undefined;
            const label = [locObj?.name, locObj?.address].filter(Boolean).join(", ");
            text = label
              ? `[Location shared: ${label}]`
              : `[Location shared: ${locObj?.latitude ?? ""}, ${locObj?.longitude ?? ""}]`;
          }

          if (!text && media.length === 0) continue;

          seenMessageIds.add(messageId);
          messages.push({
            phoneNumberId,
            wabaId,
            messageId,
            fromPhone,
            profileName: nameByWaId.get(fromPhone) || null,
            text,
            media,
            timestampMs,
            messageType,
          });
        }
      }

      if (Array.isArray(value.statuses)) {
        for (const s of value.statuses) {
          const messageId = s?.id ? String(s.id).trim() : "";
          const rawStatus =
            typeof s?.status === "string" ? s.status.toLowerCase() : "";
          if (
            !messageId ||
            (rawStatus !== "sent" &&
              rawStatus !== "delivered" &&
              rawStatus !== "read" &&
              rawStatus !== "failed")
          ) {
            continue;
          }
          const errObj = Array.isArray(s.errors) ? s.errors[0] : undefined;
          statuses.push({
            phoneNumberId,
            messageId,
            recipientId: s?.recipient_id ? String(s.recipient_id).replace(/\D/g, "") : "",
            status: rawStatus,
            errorMessage:
              typeof errObj?.message === "string"
                ? errObj.message
                : typeof errObj?.title === "string"
                ? errObj.title
                : null,
            timestampMs: parseTimestampMs(s.timestamp),
          });
        }
      }
    }
  }

  return { messages, statuses };
}

interface GraphErrorShape {
  error?: {
    message?: string;
    code?: number;
    error_user_msg?: string;
  };
}

async function waGraphJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & GraphErrorShape;
  if (!res.ok || data.error) {
    throw new Error(
      data.error?.error_user_msg ||
        data.error?.message ||
        `WhatsApp Cloud API request failed (HTTP ${res.status})`
    );
  }
  return data;
}

/**
 * Verifies a dealership's WhatsApp Business Phone Number ID & System User Token
 * before storing credentials.
 */
export async function verifyWhatsAppPhoneNumber(params: {
  phoneNumberId: string;
  accessToken: string;
}): Promise<WhatsAppPhoneProfile> {
  const cleanId = params.phoneNumberId.trim();
  if (!/^\d{6,30}$/.test(cleanId)) {
    throw new Error("WhatsApp Phone Number ID must be a numeric ID from Meta Business Suite.");
  }

  const url = new URL(`${META_GRAPH_BASE}/${encodeURIComponent(cleanId)}`);
  url.searchParams.set("fields", "id,display_phone_number,verified_name,quality_rating");

  const data = await waGraphJson<{
    id: string;
    display_phone_number?: string;
    verified_name?: string;
    quality_rating?: string;
  }>(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken.trim()}` },
  });

  return {
    phoneNumberId: String(data.id || cleanId),
    displayPhoneNumber:
      typeof data.display_phone_number === "string" ? data.display_phone_number : null,
    verifiedName: typeof data.verified_name === "string" ? data.verified_name : null,
    qualityRating: typeof data.quality_rating === "string" ? data.quality_rating : null,
  };
}

/**
 * Sends a text message through the official WhatsApp Business Cloud API.
 */
export async function sendWhatsAppCloudTextMessage(params: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  body: string;
}): Promise<{ messageId: string }> {
  const recipient = normalizeWhatsAppRecipientPhone(params.toPhone);
  if (!recipient) {
    throw new Error("Buyer phone number is invalid for WhatsApp Cloud API.");
  }

  const data = await waGraphJson<{ messages?: Array<{ id?: string }> }>(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "text",
        text: {
          preview_url: true,
          body: params.body.trim(),
        },
      }),
    }
  );

  return {
    messageId: String(data.messages?.[0]?.id || `wamid_${Date.now()}`),
  };
}

/**
 * Sends an image or document attachment through the official WhatsApp Business Cloud API.
 */
export async function sendWhatsAppCloudMediaMessage(params: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  attachment: Pick<ChatAttachment, "url" | "name" | "contentType">;
  caption?: string;
}): Promise<{ messageId: string }> {
  const recipient = normalizeWhatsAppRecipientPhone(params.toPhone);
  if (!recipient) {
    throw new Error("Buyer phone number is invalid for WhatsApp Cloud API.");
  }
  if (!/^https:\/\//i.test(params.attachment.url)) {
    throw new Error("WhatsApp attachment URL must be a public HTTPS URL.");
  }

  const isImage = params.attachment.contentType.toLowerCase().startsWith("image/");
  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipient,
    type: isImage ? "image" : "document",
  };

  if (isImage) {
    payload.image = {
      link: params.attachment.url,
      ...(params.caption?.trim() ? { caption: params.caption.trim() } : {}),
    };
  } else {
    payload.document = {
      link: params.attachment.url,
      filename: params.attachment.name || "Document",
      ...(params.caption?.trim() ? { caption: params.caption.trim() } : {}),
    };
  }

  const data = await waGraphJson<{ messages?: Array<{ id?: string }> }>(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify(payload),
    }
  );

  return {
    messageId: String(data.messages?.[0]?.id || `wamid_${Date.now()}`),
  };
}

/**
 * Resolves a temporary download URL for an inbound WhatsApp media asset ID.
 */
export async function resolveWhatsAppMediaDownload(params: {
  mediaId: string;
  accessToken: string;
}): Promise<{ url: string; mimeType: string }> {
  if (!isValidWhatsAppMediaId(params.mediaId)) {
    throw new Error("Invalid WhatsApp media ID.");
  }

  const data = await waGraphJson<{ url?: string; mime_type?: string }>(
    `${META_GRAPH_BASE}/${encodeURIComponent(params.mediaId)}`,
    {
      headers: { Authorization: `Bearer ${params.accessToken}` },
    }
  );

  if (!data.url || !/^https:\/\//i.test(data.url)) {
    throw new Error("WhatsApp media download URL unavailable.");
  }

  return {
    url: data.url,
    mimeType: typeof data.mime_type === "string" ? data.mime_type : "application/octet-stream",
  };
}
