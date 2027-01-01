import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import {
  exchangeCodeForLongLivedUserToken,
  fetchManagedMetaPages,
  fetchMetaAuthorizedUserId,
} from "@/lib/social/meta-graph";
import {
  encryptSocialToken,
  META_OAUTH_NONCE_COOKIE,
  META_PENDING_PAGES_COOKIE,
  verifyMetaOAuthState,
} from "@/lib/social/token-crypto";
import { saveMetaSocialConnection } from "@/lib/social/service";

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
 * GET /api/admin/social/meta/callback
 * Completes the Meta OAuth 2.0 flow, verifies CSRF state + tenant ownership,
 * fetches managed Facebook Pages & linked Instagram Business accounts, and either
 * connects immediately (1 page) or hands off an encrypted page-picker cookie (2+ pages).
 */
export async function GET(request: Request) {
  const origin = resolvePublicOrigin(request);
  const socialPageUrl = new URL("/admin/marketing/social", origin);
  const reqUrl = new URL(request.url);

  const errorParam = reqUrl.searchParams.get("error");
  if (errorParam) {
    socialPageUrl.searchParams.set("meta_error", "cancelled");
    return NextResponse.redirect(socialPageUrl);
  }

  const code = reqUrl.searchParams.get("code")?.trim();
  const stateParam = reqUrl.searchParams.get("state")?.trim();
  if (!code || !stateParam) {
    socialPageUrl.searchParams.set("meta_error", "invalid_callback");
    return NextResponse.redirect(socialPageUrl);
  }

  const verifiedState = verifyMetaOAuthState(stateParam);
  const cookieStore = await cookies();
  const cookieNonce = cookieStore.get(META_OAUTH_NONCE_COOKIE)?.value || "";

  if (!verifiedState || !cookieNonce || verifiedState.nonce !== cookieNonce) {
    socialPageUrl.searchParams.set("meta_error", "invalid_state");
    const res = NextResponse.redirect(socialPageUrl);
    res.cookies.delete(META_OAUTH_NONCE_COOKIE);
    return res;
  }

  const ctx = await getAuthenticatedTenantContext();
  if (
    !ctx.isAuthenticated ||
    ctx.isSupportView ||
    ctx.dealershipId !== verifiedState.dealershipId ||
    ctx.userId !== verifiedState.userId
  ) {
    socialPageUrl.searchParams.set("meta_error", "tenant_mismatch");
    const res = NextResponse.redirect(socialPageUrl);
    res.cookies.delete(META_OAUTH_NONCE_COOKIE);
    return res;
  }

  const rbac = await requireTenantRole(["owner", "admin", "manager"], ctx.dealershipId);
  if (!rbac.authorized) {
    socialPageUrl.searchParams.set("meta_error", "forbidden");
    const res = NextResponse.redirect(socialPageUrl);
    res.cookies.delete(META_OAUTH_NONCE_COOKIE);
    return res;
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    socialPageUrl.searchParams.set("meta_error", "plan_locked");
    const res = NextResponse.redirect(socialPageUrl);
    res.cookies.delete(META_OAUTH_NONCE_COOKIE);
    return res;
  }

  try {
    const redirectUri = `${origin}/api/admin/social/meta/callback`;
    const tokenRes = await exchangeCodeForLongLivedUserToken({ code, redirectUri });
    const [pages, metaUserId] = await Promise.all([
      fetchManagedMetaPages(tokenRes.accessToken),
      fetchMetaAuthorizedUserId(tokenRes.accessToken),
    ]);

    if (pages.length === 0) {
      socialPageUrl.searchParams.set("meta_error", "no_pages");
      const res = NextResponse.redirect(socialPageUrl);
      res.cookies.delete(META_OAUTH_NONCE_COOKIE);
      return res;
    }

    // Single Facebook Page -> connect automatically!
    if (pages.length === 1) {
      const saved = await saveMetaSocialConnection({
        dealershipId: ctx.dealershipId,
        userId: ctx.userId,
        metaUserId,
        page: pages[0],
        tokenExpiresAtIso: tokenRes.expiresAtIso,
      });

      if (!saved.success) {
        socialPageUrl.searchParams.set("meta_error", "save_failed");
      } else {
        socialPageUrl.searchParams.set("meta_connected", "1");
      }

      const res = NextResponse.redirect(socialPageUrl);
      res.cookies.delete(META_OAUTH_NONCE_COOKIE);
      res.cookies.delete(META_PENDING_PAGES_COOKIE);
      return res;
    }

    // Multiple Facebook Pages -> store encrypted short-lived picker cookie so dealer chooses which Page belongs to this dealership
    const pendingPayload = JSON.stringify({
      dealershipId: ctx.dealershipId,
      exp: Date.now() + 10 * 60 * 1000,
      metaUserId,
      tokenExpiresAtIso: tokenRes.expiresAtIso,
      pages: pages.slice(0, 15),
    });

    const encryptedCookie = encryptSocialToken(pendingPayload);
    socialPageUrl.searchParams.set("select_page", "1");

    const res = NextResponse.redirect(socialPageUrl);
    res.cookies.delete(META_OAUTH_NONCE_COOKIE);
    res.cookies.set(META_PENDING_PAGES_COOKIE, encryptedCookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/",
      maxAge: 10 * 60,
    });
    return res;
  } catch (err) {
    console.error("[Meta OAuth Callback] Exchange failed:", err);
    socialPageUrl.searchParams.set("meta_error", "exchange_failed");
    const res = NextResponse.redirect(socialPageUrl);
    res.cookies.delete(META_OAUTH_NONCE_COOKIE);
    return res;
  }
}
