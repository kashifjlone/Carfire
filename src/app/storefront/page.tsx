import React, { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { fetchStorefrontCatalogByHost } from "@/lib/supabase/queries";
import { fetchStorefrontBrandingByHost } from "@/lib/branding/actions";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { VehicleCard } from "@/components/storefront/VehicleCard";
import { VehicleFilterBar } from "@/components/storefront/VehicleFilterBar";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";
import type { PublicVehicleSummary } from "@/lib/types/inventory";

interface StorefrontPageProps {
  searchParams: Promise<{
    body?: string;
    transmission?: string;
    condition?: string;
    sort?: string;
    q?: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function StorefrontCatalogPage({ searchParams }: StorefrontPageProps) {
  const query = await searchParams;
  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const supabase = await createClient();

  // 1. Fetch storefront config
  const { data: configData } = await supabase.rpc("public_storefront_config", { p_host: host });
  const config = configData || {
    name: "Southern Auto Group",
    phone: "02 9999 8888",
    licences: [{ type: "Motor Dealer", number: "MD089123", jurisdiction: "NSW" }],
  };

  // 2. Query published vehicles via allowlisted security-definer RPC, or host-resolved service query
  const { data: rpcVehiclesData } = await supabase.rpc("public_vehicles", {
    p_host: host,
    p_body: query.body || null,
    p_transmission: query.transmission || null,
    p_condition: query.condition || null,
    p_sort: query.sort || "newest",
    p_limit: 24,
    p_offset: 0,
  });

  const [liveCatalog, branding] = await Promise.all([
    Promise.resolve(
      Array.isArray(rpcVehiclesData) && rpcVehiclesData.length > 0
        ? (rpcVehiclesData as PublicVehicleSummary[])
        : null
    ).then(
      (rpc) =>
        rpc ||
        fetchStorefrontCatalogByHost(host, {
          body: query.body,
          transmission: query.transmission,
          condition: query.condition,
          sort: query.sort,
        })
    ),
    fetchStorefrontBrandingByHost(host),
  ]);

  const r2PublicDomain =
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev";

  // Mock sample catalog for local preview if DB is fresh
  const vehicles: PublicVehicleSummary[] = liveCatalog || [
    {
      id: "mock-1",
      slug: "2021-toyota-rav4-gxl-s1042",
      make: "Toyota",
      model: "RAV4",
      year: 2021,
      variant: "GXL AWD Hybrid",
      body_type: "suv",
      transmission: "automatic",
      odometer_km: 48500,
      total_price_cents: 3499000,
      egc_price_cents: 3250000,
      cover_image_key: null,
      published_at: new Date().toISOString(),
    },
    {
      id: "mock-2",
      slug: "2020-hyundai-i30-active-s1043",
      make: "Hyundai",
      model: "i30",
      year: 2020,
      variant: "Active",
      body_type: "hatch",
      transmission: "automatic",
      odometer_km: 62000,
      total_price_cents: 2199000,
      egc_price_cents: 2020000,
      cover_image_key: null,
      published_at: new Date().toISOString(),
    },
    {
      id: "mock-3",
      slug: "2019-ford-ranger-wildtrak-s1044",
      make: "Ford",
      model: "Ranger",
      year: 2019,
      variant: "Wildtrak 4x4",
      body_type: "ute",
      transmission: "automatic",
      odometer_km: 89000,
      total_price_cents: 4299000,
      egc_price_cents: 3999000,
      cover_image_key: null,
      published_at: new Date().toISOString(),
    },
  ];

  const licence = config.licences?.[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <StorefrontHeader
        dealershipName={config.name}
        phone={config.phone}
        licenceNumber={licence?.number}
        state={licence?.jurisdiction}
        primaryColor={branding.primaryColor}
        accentColor={branding.accentColor}
        logoUrl={branding.logoUrl}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-extrabold tracking-tight">{branding.heroHeadline}</h1>
          <p className="text-sm text-slate-500 mt-1">{branding.heroSubheadline}</p>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mt-2">
            Hours: {branding.openingHours}
          </p>
        </div>

        {/* Filter Bar */}
        <Suspense fallback={<div className="h-16 bg-white rounded-2xl animate-pulse mb-8" />}>
          <VehicleFilterBar />
        </Suspense>

        {/* Vehicle Catalog Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {vehicles.map((v) => (
            <VehicleCard key={v.id} vehicle={v} r2PublicDomain={r2PublicDomain} />
          ))}
        </div>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 mt-12 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-4">
          <span>{config.name} • {licence?.jurisdiction || "NSW"} {licence?.number || "MD089123"}</span>
          <Link href="/privacy" className="text-blue-600 hover:underline font-semibold">
            Privacy Policy &amp; APP 8 Notice
          </Link>
          <PoweredByCarfire />
        </div>
      </footer>
    </div>
  );
}
