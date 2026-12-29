import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import { createServiceRoleClient } from "@/lib/supabase/admin";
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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/chat/upload
 * Uploads a tenant-isolated chat attachment (image, PDF, doc, spreadsheet) to Cloudflare R2
 * for an authenticated CRM staff member.
 */
export async function POST(request: NextRequest) {
  try {
    const ctx = await getAuthenticatedTenantContext();
    const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], ctx.dealershipId);
    if (!rbac.authorized) {
      return NextResponse.json({ success: false, error: rbac.error || "Forbidden" }, { status: 403 });
    }
    if (ctx.isSupportView) {
      return NextResponse.json(
        { success: false, error: "File uploads are disabled in Read-Only Support View." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const leadId = String(formData.get("leadId") || "").trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "No file provided." }, { status: 400 });
    }
    if (!leadId) {
      return NextResponse.json({ success: false, error: "Missing leadId." }, { status: 400 });
    }

    // Verify lead belongs to authenticated dealership when using real UUID lead
    if (UUID_REGEX.test(leadId) && UUID_REGEX.test(ctx.dealershipId)) {
      const admin = createServiceRoleClient();
      if (admin) {
        const { data: leadRow } = await admin
          .from("leads")
          .select("id")
          .eq("id", leadId)
          .eq("dealership_id", ctx.dealershipId)
          .maybeSingle();
        if (!leadRow) {
          return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
        }
      }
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
        { success: false, error: "Cloudflare R2 storage credentials are not configured." },
        { status: 500 }
      );
    }

    const safeName = sanitizeAttachmentFilename(file.name);
    const ext = getChatAttachmentExtension(mime);
    const key = buildChatAttachmentKey({
      dealershipId: ctx.dealershipId,
      leadId,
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
    const message = err instanceof Error ? err.message : "Failed to upload attachment.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
