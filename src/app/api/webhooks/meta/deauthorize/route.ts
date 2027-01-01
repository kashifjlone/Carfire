import { NextResponse } from "next/server";
import {
  getConfiguredMetaSignedRequestSecrets,
  parseAndVerifyMetaSignedRequest,
  processMetaDataDeletionRequest,
  resolveSafePublicOrigin,
} from "@/lib/social/data-deletion";

/**
 * GET /api/webhooks/meta/deauthorize
 * Safe diagnostic health check for Meta Facebook Login → Deauthorize Callback URL.
 */
export async function GET() {
  const secrets = getConfiguredMetaSignedRequestSecrets();
  return NextResponse.json({
    ok: true,
    endpoint: "/api/webhooks/meta/deauthorize",
    method: "POST (application/x-www-form-urlencoded: signed_request)",
    configured: secrets.length > 0,
  });
}

/**
 * POST /api/webhooks/meta/deauthorize
 * Triggered automatically when a dealer admin removes Carfire from Facebook
 * Settings → Business Integrations. Revokes stored OAuth token(s) cleanly.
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
    isDeauthorize: true,
    publicOrigin: resolveSafePublicOrigin(request),
  });

  return NextResponse.json({
    ok: true,
    confirmation_code: result.confirmationCode,
    status: result.status,
  });
}
