import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { resolvePublicDealershipIdByHost } from "@/lib/website/tenant-public";
import { verifyLiveChatToken } from "@/lib/crm/live-chat";
import { BUCKET_NAME, s3Client } from "@/lib/storage/s3";
import {
  buildChatAttachmentKey,
  getChatAttachmentExtension,
  getPublicR2BaseUrl,
  isAllowedChatAttachmentMime,
  isLiveR2Configured,
  MAX_CHAT_ATTACHMENT_BYTES,
  sanitizeAttachmentFilename,
  type ChatAttachment,
} from "@/lib/crm/attachments";

function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}

/**
 * POST /api/public/live-chat/upload
 * Uploads a storefront buyer chat attachment to Cloudflare R2 under the verified
 * tenant & lead namespace using the buyer's signed Live Chat session token.
 */
export async function POST(request: NextRequest) {
  try {
    const token = verifyLiveChatToken(extractBearerToken(request));
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Chat session expired. Please reconnect." },
        { status: 401 }
      );
    }

    const headerStore = await headers();
    const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
    const hostDealershipId = await resolvePublicDealershipIdByHost(host);

    if (token.dealershipId !== hostDealershipId) {
      return NextResponse.json(
        { success: false, error: "Chat session does not match this dealership." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "No file provided." }, { status: 400 });
    }

    const mime = (file.type || "").toLowerCase();
    if (!isAllowedChatAttachmentMime(mime)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Unsupported file type. Allowed: JPG, PNG, WebP, GIF, PDF, Word, Excel, TXT, and CSV.",
        },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_CHAT_ATTACHMENT_BYTES) {
      return NextResponse.json(
        { success: false, error: "File must be larger than 0 bytes and under 4 MB." },
        { status: 400 }
      );
    }

    if (!isLiveR2Configured()) {
      return NextResponse.json(
        { success: false, error: "File upload storage is currently unavailable." },
        { status: 503 }
      );
    }

    const safeName = sanitizeAttachmentFilename(file.name);
    const ext = getChatAttachmentExtension(mime);
    const key = buildChatAttachmentKey({
      dealershipId: token.dealershipId,
      leadId: token.leadId,
      fileUuid: randomUUID(),
      extension: ext,
    });

    const buffer = Buffer.from(await file.arrayBuffer());
    const isInlineSafe = mime.startsWith("image/") || mime === "application/pdf";

    await s3Client.send(
      new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: mime,
        ContentDisposition: `${isInlineSafe ? "inline" : "attachment"}; filename="${safeName.replace(/"/g, "")}"`,
      })
    );

    const attachment: ChatAttachment = {
      url: `${getPublicR2BaseUrl()}/${key}`,
      name: safeName,
      contentType: mime,
      sizeBytes: file.size,
      key,
    };

    return NextResponse.json({ success: true, attachment });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to upload file.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
