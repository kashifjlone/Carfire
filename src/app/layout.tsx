import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { AnalyticsScripts } from "@/components/analytics/AnalyticsScripts";
import { FloatingContactWidget } from "@/components/support/FloatingContactWidget";
import { fetchStorefrontBrandingByHost } from "@/lib/branding/actions";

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

  try {
    const headerStore = await headers();
    const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "";
    if (host) {
      const branding = await fetchStorefrontBrandingByHost(host);
      tenantMetaPixelId = branding.metaPixelId || "";
      tenantGaId = branding.gaMeasurementId || "";
    }
  } catch {
    // Non-blocking fallback when headers() is unavailable
  }

  return (
    <html lang="en-AU">
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
        <PwaRegistrar />
        <FloatingContactWidget />
        <AnalyticsScripts tenantMetaPixelId={tenantMetaPixelId} tenantGaId={tenantGaId} />
      </body>
    </html>
  );
}
