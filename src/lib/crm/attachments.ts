import { z } from "zod";

export const MAX_CHAT_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4MB (safe within Vercel serverless payload limits)
export const MAX_ATTACHMENTS_PER_MESSAGE = 3;

export const ALLOWED_CHAT_ATTACHMENT_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
] as const;

export type AllowedChatAttachmentMime = (typeof ALLOWED_CHAT_ATTACHMENT_MIMES)[number];

export const CHAT_ATTACHMENT_ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,image/gif,application/pdf,.doc,.docx,.xls,.xlsx,.txt,.csv";

const MIME_TO_EXT: Record<AllowedChatAttachmentMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/plain": "txt",
  "text/csv": "csv",
};

export interface ChatAttachment {
  url: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  key?: string;
}

export const ChatAttachmentSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Invalid attachment URL.")
    .refine((val) => val.startsWith("https://") || val.startsWith("http://"), {
      message: "Attachment URL must use http(s).",
    }),
  name: z.string().trim().min(1).max(160),
  contentType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().nonnegative().max(MAX_CHAT_ATTACHMENT_BYTES),
  key: z.string().trim().max(400).optional(),
});

export const ChatAttachmentsArraySchema = z
  .array(ChatAttachmentSchema)
  .max(MAX_ATTACHMENTS_PER_MESSAGE, `You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`);

export function isAllowedChatAttachmentMime(
  mime: string | null | undefined
): mime is AllowedChatAttachmentMime {
  if (!mime) return false;
  return (ALLOWED_CHAT_ATTACHMENT_MIMES as readonly string[]).includes(mime.toLowerCase());
}

export function getChatAttachmentExtension(mime: AllowedChatAttachmentMime): string {
  return MIME_TO_EXT[mime];
}

export function isImageAttachment(attachment: Pick<ChatAttachment, "contentType">): boolean {
  return attachment.contentType.toLowerCase().startsWith("image/");
}

export function sanitizeAttachmentFilename(rawName: string | null | undefined): string {
  const cleaned = String(rawName || "attachment")
    .replace(/[\\/\r\n\t\0<>:"|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "attachment";
  return cleaned.length > 120 ? cleaned.slice(0, 120) : cleaned;
}

export function formatFileSize(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Safely extracts validated ChatAttachment entries from JSONB `lead_activities.details`.
 */
export function extractChatAttachments(
  raw: unknown
): ChatAttachment[] {
  if (!Array.isArray(raw)) return [];
  const valid: ChatAttachment[] = [];
  for (const item of raw) {
    const parsed = ChatAttachmentSchema.safeParse(item);
    if (parsed.success) {
      valid.push(parsed.data);
    }
    if (valid.length >= MAX_ATTACHMENTS_PER_MESSAGE) break;
  }
  return valid;
}

/**
 * Server-constructs tenant-isolated R2 object keys for chat file attachments.
 * Pattern: dealerships/{dealershipId}/chat-attachments/{leadId}/{fileUuid}.{ext}
 */
export function buildChatAttachmentKey(params: {
  dealershipId: string;
  leadId: string;
  fileUuid: string;
  extension: string;
}): string {
  const safeLead = params.leadId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeUuid = params.fileUuid.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeExt = params.extension.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "bin";
  return `dealerships/${params.dealershipId}/chat-attachments/${safeLead}/${safeUuid}.${safeExt}`;
}

export function getPublicR2BaseUrl(): string {
  return (
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev"
  ).replace(/\/+$/, "");
}

export function isLiveR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCESS_KEY_ID &&
      !String(process.env.R2_ACCESS_KEY_ID).includes("mock") &&
      Boolean(process.env.R2_ACCOUNT_ID) &&
      !String(process.env.R2_ACCOUNT_ID).includes("your_")
  );
}
