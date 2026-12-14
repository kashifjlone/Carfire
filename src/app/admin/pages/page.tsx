import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { getDealershipDomainsAction } from "@/lib/domains/actions";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { WebPagesClient } from "@/components/admin/WebPagesClient";

export const dynamic = "force-dynamic";

export default async function AdminWebPagesPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [domains, { vehicles }, branding] = await Promise.all([
    getDealershipDomainsAction(ctx.dealershipId),
    fetchTenantVehicles(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
  ]);

  const primaryDomain =
    domains.find((d) => d.is_primary) ??
    domains.find((d) => d.status === "active") ??
    domains[0] ??
    null;

  const publishedVehicles = vehicles
    .filter((v) => v.publication_status === "published")
    .map((v) => ({
      id: v.id,
      slug: v.slug,
      stockNumber: v.stock_number,
      title: `${v.year} ${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ""}`,
      make: v.make,
      totalPriceCents: v.total_price_cents,
    }));

  const makes = Array.from(new Set(publishedVehicles.map((v) => v.make))).sort();

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Web Pages &amp; Website Routes</h1>
        <p className="text-sm text-slate-500 mt-1">
          View and preview all public pages of your dealership&apos;s website — Index storefront,
          Vehicle Detail Pages, QR Passports, SEO brand pages, and PWA manifest.
        </p>
      </div>

      <WebPagesClient
        dealershipName={ctx.dealershipName}
        primaryHost={primaryDomain?.hostname ?? null}
        domainCount={domains.length}
        heroTitle={branding.heroHeadline || `${ctx.dealershipName} Showroom`}
        publishedVehicles={publishedVehicles}
        makes={makes}
      />
    </div>
  );
}
