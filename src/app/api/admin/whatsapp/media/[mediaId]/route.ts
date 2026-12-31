import { NextResponse } from "next/server";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import {
  isValidWhatsAppMediaId,
  resolveWhatsAppMediaDownload,
} from "@/lib/whatsapp/cloud-api";
import { getWhatsAppDecryptedCredentials } from "@/lib/whatsapp/service";

const SAFE_INLINE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "video/mp4",
  "audio/ogg",
  "audio/mpeg",
]);

/**
 * GET /api/admin/whatsapp/media/[mediaId]
 * Authenticated tenant-scoped media proxy for inbound WhatsApp Cloud API photos & documents.
 * Keeps the dealership's encrypted WhatsApp access token strictly on the server.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ mediaId: string }> }
) {
  const { mediaId } = await context.params;
  if (!isValidWhatsAppMediaId(mediaId)) {
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
  }

  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const rbac = await requireTenantRole(
    ["owner", "admin", "manager", "sales"],
    ctx.dealershipId
  );
  if (!rbac.authorized) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const creds = await getWhatsAppDecryptedCredentials(ctx.dealershipId);
  if (!creds) {
    return NextResponse.json(
      { error: "WhatsApp Business Cloud API is not connected." },
      { status: 404 }
    );
  }

  try {
    const resolved = await resolveWhatsAppMediaDownload({
      mediaId,
      accessToken: creds.accessToken,
    });

    const upstream = await fetch(resolved.url, {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
      cache: "no-store",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Failed to fetch WhatsApp media from Meta." },
        { status: 502 }
      );
    }

    const rawMime = (upstream.headers.get("content-type") || resolved.mimeType)
      .split(";")[0]
      .trim()
      .toLowerCase();
    const isSafeInline = SAFE_INLINE_MIMES.has(rawMime);

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": isSafeInline ? rawMime : "application/octet-stream",
        "Content-Disposition": isSafeInline
          ? "inline"
          : `attachment; filename="whatsapp-${mediaId}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    console.error("[WhatsApp Media Proxy] Error:", err);
    return NextResponse.json(
      { error: "Could not download WhatsApp media." },
      { status: 502 }
    );
  }
}
