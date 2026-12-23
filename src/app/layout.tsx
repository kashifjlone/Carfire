import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { AnalyticsScripts } from "@/components/analytics/AnalyticsScripts";
import { FloatingContactWidget } from "@/components/support/FloatingContactWidget";
import { fetchStorefrontBrandingByHost } from "@/lib/branding/actions";
import {
  isTurnstileSiteKeyConfigured,
  TURNSTILE_SCRIPT_URL,
} from "@/lib/security/turnstile";

export const metadata: Metadata = {
  title: "Australian Used-Car Dealership SaaS",
  description: "B2B multi-tenant SaaS platform for independent Australian used-car dealerships",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/app-icon?size=192",
    apple: "/app-icon?size=192",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let tenantMetaPixelId = "";
  let tenantGaId = "";
  let isDashboardRoute = false;
  const turnstileConfigured = isTurnstileSiteKeyConfigured(
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  );

  try {
    const headerStore = await headers();
    const pathname = headerStore.get("x-pathname") || "";
    isDashboardRoute =
      pathname.startsWith("/admin") || pathname.startsWith("/super-admin");
    const isAdminOrAuthRoute =
      isDashboardRoute ||
      pathname.startsWith("/login") ||
      pathname.startsWith("/auth") ||
      pathname.startsWith("/onboarding");

    if (!isAdminOrAuthRoute) {
      const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "";
      if (host) {
        const branding = await fetchStorefrontBrandingByHost(host);
        tenantMetaPixelId = branding.metaPixelId || "";
        tenantGaId = branding.gaMeasurementId || "";
      }
    }
  } catch {
    // Non-blocking fallback when headers() is unavailable
  }

  const shouldPreloadTurnstile = turnstileConfigured && !isDashboardRoute;

  return (
    <html lang="en-AU">
      {shouldPreloadTurnstile && (
        <head>
          <link
            rel="preconnect"
            href="https://challenges.cloudflare.com"
            crossOrigin="anonymous"
          />
          <link rel="dns-prefetch" href="https://challenges.cloudflare.com" />
          {/* Start downloading Cloudflare Turnstile in parallel with HTML parsing (much faster than afterInteractive) */}
          <script src={TURNSTILE_SCRIPT_URL} async defer />
        </head>
      )}
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
        <PwaRegistrar />
        <FloatingContactWidget />
        <AnalyticsScripts tenantMetaPixelId={tenantMetaPixelId} tenantGaId={tenantGaId} />
      </body>
    </html>
  );
}
