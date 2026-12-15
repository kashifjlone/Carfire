import React from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { MapPin, Phone, Car, ArrowRight, Building2 } from "lucide-react";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { fetchPublicStorefrontContext } from "@/lib/website/tenant-public";

export const dynamic = "force-dynamic";

export default async function LocationsPage() {
  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const { config, branding, branches } = await fetchPublicStorefrontContext(host);
  const licence = config.licences?.[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <StorefrontHeader
        dealershipName={config.name}
        phone={config.phone}
        licenceNumber={branding.dealerLicenceNumber || licence?.number}
        state={licence?.jurisdiction || "NSW"}
        primaryColor={branding.primaryColor}
        accentColor={branding.accentColor}
        logoUrl={branding.logoUrl}
        showLocationsLink={branches.length > 1}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5" />
              <span>{config.name} Locations</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
              Our Dealership Yards &amp; Branches
            </h1>
            <p className="text-sm text-slate-500 max-w-2xl">
              Visit any of our {branches.length || 1} showroom locations or browse live vehicles available at each yard.
            </p>
          </div>

          <Link
            href="/storefront"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition self-start"
          >
            <span>Browse All Combined Stock</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {branches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-500">
              All vehicles are available at our primary {config.name} showroom.
            </p>
            <Link
              href="/storefront"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
            >
              <span>View Inventory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {branches.map((branch) => {
              const fullAddress = [branch.address, branch.suburb, branch.state, branch.postcode]
                .filter(Boolean)
                .join(", ");

              return (
                <div
                  key={branch.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col justify-between space-y-5 hover:shadow-md transition"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-lg font-black tracking-tight">{branch.name}</h2>
                      {branch.state && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                          {branch.state}
                        </span>
                      )}
                    </div>

                    <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                      {fullAddress && (
                        <div className="flex items-start gap-2">
                          <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                          <span>{fullAddress}</span>
                        </div>
                      )}

                      {branch.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                          <a
                            href={`tel:${branch.phone}`}
                            className="font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600 transition"
                          >
                            {branch.phone}
                          </a>
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <Car className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {branch.vehicleCount}{" "}
                          {branch.vehicleCount === 1 ? "Vehicle" : "Vehicles"} in Stock
                        </span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/storefront?branch=${encodeURIComponent(branch.id)}#catalog`}
                    style={{ backgroundColor: branding.primaryColor }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-sm hover:opacity-95 transition"
                  >
                    <span>View Yard Inventory</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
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
