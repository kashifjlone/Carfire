import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { extractWildcardSubdomain, normalizeHost } from "@/lib/domains/resolver";

export function middleware(request: NextRequest) {
  const host = request.headers.get("host") || "";
  const normalisedHost = normalizeHost(host);
  const wildcardSubdomain = extractWildcardSubdomain(host);

  // Detect and enforce canonical apex vs www redirect if requested
  // In production, www.dealer.com.au permanent redirects (308) to dealer.com.au (or vice-versa)
  if (normalisedHost.startsWith("www.") && !normalisedHost.includes("localhost")) {
    const canonicalHost = normalisedHost.replace(/^www\./, "");
    const url = request.nextUrl.clone();
    url.host = canonicalHost;
    url.port = "";
    return NextResponse.redirect(url, { status: 308 });
  }

  // Optional production admin auth gate (enabled via ENFORCE_ADMIN_AUTH=true)
  if (
    process.env.ENFORCE_ADMIN_AUTH === "true" &&
    request.nextUrl.pathname.startsWith("/admin")
  ) {
    const hasDemoCookie = request.cookies.get("carfire_demo_session")?.value === "1";
    const hasSupabaseCookie = request.cookies
      .getAll()
      .some((c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"));

    if (!hasDemoCookie && !hasSupabaseCookie) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Forward normalised host & optional wildcard subdomain header to Server Components & Route Handlers
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-forwarded-host", host);
  requestHeaders.set("x-tenant-host", normalisedHost);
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
