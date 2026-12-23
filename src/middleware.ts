import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { extractWildcardSubdomain, normalizeHost } from "@/lib/domains/resolver";

export function middleware(request: NextRequest) {
  const host = request.headers.get("host") || "";
  const normalisedHost = normalizeHost(host);
  const wildcardSubdomain = extractWildcardSubdomain(host);

  // Detect and enforce canonical apex vs www redirect if requested
  if (normalisedHost.startsWith("www.") && !normalisedHost.includes("localhost")) {
    const canonicalHost = normalisedHost.replace(/^www\./, "");
    const url = request.nextUrl.clone();
    url.host = canonicalHost;
    url.port = "";
    return NextResponse.redirect(url, { status: 308 });
  }

  // Enforce login gate on /admin and /super-admin whenever real Supabase Auth is configured
  // (or ENFORCE_ADMIN_AUTH=true), unless explicitly bypassed with ALLOW_OPEN_DEMO_ADMIN=true.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const isRealSupabase = Boolean(supabaseUrl && !supabaseUrl.includes("mock-project"));
  const enforceAuth =
    (isRealSupabase || process.env.ENFORCE_ADMIN_AUTH === "true") &&
    process.env.ALLOW_OPEN_DEMO_ADMIN !== "true";

  const pathname = request.nextUrl.pathname;
  const isProtectedPath =
    pathname.startsWith("/admin") || pathname.startsWith("/super-admin");

  if (enforceAuth && isProtectedPath) {
    const allowDemoCookie = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true" || !isRealSupabase;
    const hasDemoCookie =
      allowDemoCookie && request.cookies.get("carfire_demo_session")?.value === "1";

    // Supabase SSR may store either a single cookie `sb-<ref>-auth-token` or chunked `.0`/`.1` cookies
    const hasSupabaseCookie = request.cookies
      .getAll()
      .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

    if (!hasDemoCookie && !hasSupabaseCookie) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Forward normalised host, pathname, & optional wildcard subdomain header to Server Components
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-forwarded-host", host);
  requestHeaders.set("x-tenant-host", normalisedHost);
  requestHeaders.set("x-pathname", pathname);
  if (wildcardSubdomain) {
    requestHeaders.set("x-tenant-subdomain", wildcardSubdomain);
  }

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
};
