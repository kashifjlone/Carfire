import { z } from "zod";
import { buildTradeInPhotoKey, createPresignedUploadUrl } from "@/lib/storage/s3";

export const TRADE_IN_PHOTO_SLOTS = ["front", "rear", "interior", "odometer"] as const;
export type TradeInPhotoSlot = (typeof TRADE_IN_PHOTO_SLOTS)[number];

export const ALLOWED_TRADE_IN_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_TRADE_IN_PHOTO_BYTES = 10 * 1024 * 1024; // 10MB

export const TradeInPhotoMetaSchema = z.object({
  dealershipId: z.string().min(1).default("00000000-0000-0000-0000-000000000001"),
  appraisalId: z.string().min(4).max(64),
  slot: z.enum(TRADE_IN_PHOTO_SLOTS),
  contentType: z.enum(ALLOWED_TRADE_IN_IMAGE_TYPES, {
    errorMap: () => ({ message: "Only JPEG, PNG, or WebP images are permitted." }),
  }),
  sizeBytes: z
    .number()
    .int()
    .positive("Image file cannot be empty.")
    .max(MAX_TRADE_IN_PHOTO_BYTES, "Each trade-in photo must be under 10MB."),
});

export type TradeInPhotoMetaInput = z.infer<typeof TradeInPhotoMetaSchema>;

export interface TradeInPresignResult {
  success: boolean;
  error?: string;
  uploadUrl?: string;
  key?: string;
  isLiveStorage?: boolean;
}

const MIME_TO_EXT: Record<(typeof ALLOWED_TRADE_IN_IMAGE_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Validates trade-in photo metadata and issues a short-lived (120s) private R2 presigned PUT URL.
 */
export async function generateTradeInPhotoPresign(rawInput: unknown): Promise<TradeInPresignResult> {
  const parsed = TradeInPhotoMetaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid trade-in photo metadata.",
    };
  }

  const { dealershipId, appraisalId, slot, contentType, sizeBytes } = parsed.data;
  const safeAppraisalId = appraisalId.replace(/[^a-zA-Z0-9_-]/g, "");
  const key = buildTradeInPhotoKey({
    dealershipId,
    appraisalId: safeAppraisalId,
    slot,
    extension: MIME_TO_EXT[contentType],
  });

  const { uploadUrl } = await createPresignedUploadUrl({
    key,
    contentType,
    maxSizeBytes: sizeBytes,
    expiresInSeconds: 120,
  });

  const isLiveStorage = Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      !process.env.R2_ACCESS_KEY_ID.includes("mock") &&
      !process.env.R2_ACCOUNT_ID.includes("your_")
  );

  return {
    success: true,
    uploadUrl,
    key,
    isLiveStorage,
  };
}
