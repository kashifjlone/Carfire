import React from "react";
import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { fetchStorefrontCatalogByHost } from "@/lib/supabase/queries";
import { fetchStorefrontBrandingByHost } from "@/lib/branding/actions";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { VehicleCard } from "@/components/storefront/VehicleCard";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";

export const dynamic = "force-dynamic";

function formatSegmentLabel(segment: string): string {
  return decodeURIComponent(segment)
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ make: string }>;
}): Promise<Metadata> {
  const { make } = await params;
  const label = formatSegmentLabel(make);
  return {
    title: `Used ${label} Vehicles — Drive-Away Pricing | Carfire`,
    description: `Browse quality used ${label} vehicles with transparent ACL drive-away pricing and verified PPSR titles.`,
  };
}

export default async function StorefrontMakeSeoPage({
  params,
}: {
  params: Promise<{ make: string }>;
}) {
  const { make: rawSegment } = await params;
  const segment = decodeURIComponent(rawSegment).trim().toLowerCase();
  const label = formatSegmentLabel(rawSegment);

  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";

  const [catalog, branding] = await Promise.all([
    fetchStorefrontCatalogByHost(host, {}),
    fetchStorefrontBrandingByHost(host),
  ]);

  const vehicles = (catalog || []).filter((v) => {
    const m = v.make.toLowerCase();
    const b = v.body_type.toLowerCase();
    const full = `${v.make}-${v.model}`.toLowerCase();
    return m === segment || b === segment || full === segment || full.includes(segment);
  });

  const r2PublicDomain =
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <StorefrontHeader
        dealershipName="Carfire Dealership Storefront"
        phone="02 9999 8888"
        primaryColor={branding.primaryColor}
        accentColor={branding.accentColor}
        logoUrl={branding.logoUrl}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-blue-600">
              <Link href="/storefront" className="hover:underline">
                All Stock
              </Link>{" "}
              / <span>Used {label}</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight mt-1">Used {label} Vehicles</h1>
            <p className="text-sm text-slate-500 mt-1">
              {vehicles.length} {label} vehicle(s) currently available with ACL Drive-Away pricing.
            </p>
          </div>
          <Link
            href="/storefront"
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
          >
            View All Vehicles
          </Link>
        </div>

        {vehicles.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">No {label} vehicles are currently listed.</p>
            <Link href="/storefront" className="inline-block text-xs font-bold text-blue-600 hover:underline">
              Browse Full Dealership Inventory →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {vehicles.map((v) => (
              <VehicleCard key={v.id} vehicle={v} r2PublicDomain={r2PublicDomain} />
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 mt-12 text-center">
        <PoweredByCarfire />
      </footer>
    </div>
  );
}
