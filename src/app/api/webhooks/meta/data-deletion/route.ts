import { NextResponse } from "next/server";
import {
  getConfiguredMetaSignedRequestSecrets,
  parseAndVerifyMetaSignedRequest,
  processMetaDataDeletionRequest,
  resolveSafePublicOrigin,
} from "@/lib/social/data-deletion";

/**
 * GET /api/webhooks/meta/data-deletion
 * Safe diagnostic health check for Meta Basic Settings → User Data Deletion Callback URL.
 */
export async function GET() {
  const secrets = getConfiguredMetaSignedRequestSecrets();
  return NextResponse.json({
    ok: true,
    endpoint: "/api/webhooks/meta/data-deletion",
    method: "POST (application/x-www-form-urlencoded: signed_request)",
    configured: secrets.length > 0,
    appsConfigured: secrets.map((s) => s.appSource),
  });
}

/**
 * POST /api/webhooks/meta/data-deletion
 * Official Meta User Data Deletion Callback endpoint.
 *
 * Verifies Meta's HMAC-SHA256 `signed_request` against `META_APP_SECRET` (Carfire) or
 * `META_WHATSAPP_APP_SECRET` (Carfire WA), revokes any matching dealership OAuth connection,
 * records a non-PII confirmation status, and responds with `{ url, confirmation_code }`.
 */
export async function POST(request: Request) {
  const secrets = getConfiguredMetaSignedRequestSecrets();
  if (secrets.length === 0) {
    return NextResponse.json(
      { ok: false, error: "META_APP_SECRET is not configured." },
      { status: 503 }
    );
  }

  let signedRequest = "";
  const contentType = request.headers.get("content-type")?.toLowerCase() || "";

  try {
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const formData = await request.formData();
      const val = formData.get("signed_request");
      signedRequest = typeof val === "string" ? val : "";
    } else if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => ({}))) as {
        signed_request?: unknown;
      };
      signedRequest =
        typeof body?.signed_request === "string" ? body.signed_request : "";
    } else {
      const raw = await request.text();
      const params = new URLSearchParams(raw);
      signedRequest = params.get("signed_request") || "";
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to parse signed_request body." },
      { status: 400 }
    );
  }

  if (!signedRequest.trim()) {
    return NextResponse.json(
      { ok: false, error: "Missing signed_request field." },
      { status: 400 }
    );
  }

  const verified = parseAndVerifyMetaSignedRequest({
    signedRequest,
    secrets,
  });

  if (!verified.valid) {
    return NextResponse.json(
      { ok: false, error: verified.error },
      { status: 403 }
    );
  }

  const result = await processMetaDataDeletionRequest({
    userId: verified.userId,
    appSource: verified.appSource,
    isDeauthorize: false,
    publicOrigin: resolveSafePublicOrigin(request),
  });

  // Exact JSON shape required by Meta Data Deletion Callback specification
  return NextResponse.json({
    url: result.url,
    confirmation_code: result.confirmationCode,
  });
}
