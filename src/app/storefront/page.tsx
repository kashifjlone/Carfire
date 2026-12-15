import React, { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { fetchStorefrontCatalogByHost } from "@/lib/supabase/queries";
import { fetchStorefrontBrandingByHost } from "@/lib/branding/actions";
import { fetchPublicBranchesByHost } from "@/lib/website/tenant-public";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { StorefrontHeroSearch } from "@/components/storefront/StorefrontHeroSearch";
import { BodyTypeCarousel } from "@/components/storefront/BodyTypeCarousel";
import { VehicleCard } from "@/components/storefront/VehicleCard";
import { VehicleFilterBar } from "@/components/storefront/VehicleFilterBar";
import type { PublicVehicleSummary } from "@/lib/types/inventory";
import { CheckCircle2 } from "lucide-react";

interface StorefrontPageProps {
  searchParams: Promise<{
    body?: string;
    transmission?: string;
    condition?: string;
    fuel?: string;
    branch?: string;
    make?: string;
    model?: string;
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
    p_make: query.make || null,
    p_model: query.model || null,
    p_body: query.body || null,
    p_transmission: query.transmission || null,
    p_condition: query.condition || null,
    p_branch: query.branch || null,
    p_sort: query.sort || "newest",
    p_limit: 24,
    p_offset: 0,
  });

  const [liveCatalog, branding, branches] = await Promise.all([
    Promise.resolve(
      !query.fuel && Array.isArray(rpcVehiclesData) && rpcVehiclesData.length > 0
        ? (rpcVehiclesData as PublicVehicleSummary[])
        : null
    ).then(
      (rpc) =>
        rpc ||
        fetchStorefrontCatalogByHost(host, {
          body: query.body,
          transmission: query.transmission,
          condition: query.condition,
          fuel: query.fuel,
          branch: query.branch,
          make: query.make,
          model: query.model,
          sort: query.sort,
        })
    ),
    fetchStorefrontBrandingByHost(host),
    fetchPublicBranchesByHost(host),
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

  const makeModelsMap = new Map<string, Set<string>>();
  for (const v of vehicles) {
    if (!makeModelsMap.has(v.make)) makeModelsMap.set(v.make, new Set());
    makeModelsMap.get(v.make)!.add(v.model);
  }
  const makeModels = Array.from(makeModelsMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([make, modelsSet]) => ({
      make,
      models: Array.from(modelsSet).sort(),
    }));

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
        showLocationsLink={branches.length > 1}
      />

      {/* Hero Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="rounded-3xl overflow-hidden shadow-xl relative bg-[#0b1324] min-h-[210px] sm:min-h-[245px] lg:min-h-[270px] flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/storefront-hero-banner.jpg"
            alt={`${config.name} — Find Your Next Vehicle`}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0b1324] via-[#0b1324]/80 to-transparent" />

          <div className="relative z-10 max-w-xl px-6 sm:px-12 pt-6 pb-14 text-white space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-sky-300/90">
              {config.name} • Certified Vehicle Dealer
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-[1.05] uppercase">
              Find Your <span className="block text-sky-400">Next Vehicle</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-200/90 max-w-md leading-relaxed">
              Browse verified new and used drive-away vehicles ready for immediate delivery.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] font-semibold text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Verified PPSR</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                <span>ACL Drive-Away Pricing</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Overlapping Floating Search Card (Buy / Sell + Body Type / Make / Model) */}
      <Suspense fallback={<div className="max-w-4xl mx-auto -mt-12 h-28 bg-white rounded-3xl animate-pulse" />}>
        <StorefrontHeroSearch
          makeModels={makeModels}
          totalCount={vehicles.length}
          primaryColor={branding.primaryColor}
        />
      </Suspense>

      {/* Body Type & Fuel Quick Carousel */}
      <Suspense fallback={<div className="max-w-7xl mx-auto px-4 pt-8 h-28" />}>
        <BodyTypeCarousel />
      </Suspense>

      <main id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Filter Bar */}
        <Suspense fallback={<div className="h-16 bg-white rounded-2xl animate-pulse mb-8" />}>
          <VehicleFilterBar
            branches={branches.map((b) => ({ id: b.id, name: b.name }))}
          />
        </Suspense>

        {/* Vehicle Catalog Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {vehicles.map((v) => (
            <VehicleCard key={v.id} vehicle={v} r2PublicDomain={r2PublicDomain} />
          ))}
        </div>
      </main>

      <StorefrontFooter
        dealershipName={config.name}
        phone={config.phone}
        licenceLabel={`${licence?.jurisdiction || "NSW"} ${licence?.number || "MD089123"}`}
        heroHeadline={branding.heroHeadline}
        heroSubheadline={branding.heroSubheadline}
        openingHours={branding.openingHours}
        showLocationsLink={branches.length > 1}
      />
    </div>
  );
}
