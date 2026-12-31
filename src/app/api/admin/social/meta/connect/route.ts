import { NextResponse } from "next/server";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import {
  buildMetaOAuthAuthorizeUrl,
  getMetaAppCredentials,
} from "@/lib/social/meta-graph";
import {
  generateOAuthNonce,
  META_OAUTH_NONCE_COOKIE,
  signMetaOAuthState,
} from "@/lib/social/token-crypto";

function resolvePublicOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedHost) {
    const proto = forwardedProto || (forwardedHost.includes("localhost") ? "http" : "https");
    return `${proto}://${forwardedHost}`;
  }
  return url.origin;
}

/**
 * GET /api/admin/social/meta/connect
 * Starts the official multi-tenant Meta OAuth 2.0 flow so a dealership can connect
 * their own Facebook Page and linked Instagram Business account.
 */
export async function GET(request: Request) {
  const origin = resolvePublicOrigin(request);
  const socialPageUrl = new URL("/admin/marketing/social", origin);

  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated) {
    return NextResponse.redirect(new URL("/login", origin));
  }
  if (ctx.isSupportView) {
    socialPageUrl.searchParams.set("meta_error", "support_view");
    return NextResponse.redirect(socialPageUrl);
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], ctx.dealershipId);
  if (!rbac.authorized) {
    socialPageUrl.searchParams.set("meta_error", "forbidden");
    return NextResponse.redirect(socialPageUrl);
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    socialPageUrl.searchParams.set("meta_error", "plan_locked");
    return NextResponse.redirect(socialPageUrl);
  }

  const creds = getMetaAppCredentials();
  if (!creds.configured) {
    socialPageUrl.searchParams.set("meta_error", "not_configured");
    return NextResponse.redirect(socialPageUrl);
  }

  const nonce = generateOAuthNonce();
  const state = signMetaOAuthState({
    dealershipId: ctx.dealershipId,
    userId: ctx.userId,
    nonce,
  });

  const reqUrl = new URL(request.url);
  const includeLeadAds = reqUrl.searchParams.get("include_leads") === "1";
  const includeMessaging = reqUrl.searchParams.get("include_messaging") === "1";

  const redirectUri = `${origin}/api/admin/social/meta/callback`;
  const authorizeUrl = buildMetaOAuthAuthorizeUrl({
    state,
    redirectUri,
    appId: creds.appId,
    includeLeadAds,
    includeMessaging,
  });

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(META_OAUTH_NONCE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 15 * 60, // 15 minutes
  });
  return response;
}
