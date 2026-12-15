import React from "react";
import { headers } from "next/headers";
import { Phone, Clock, MapPin, ShieldCheck } from "lucide-react";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { ContactFormClient } from "@/components/storefront/ContactFormClient";
import {
  fetchPublicStorefrontContext,
  resolvePublicDealershipIdByHost,
} from "@/lib/website/tenant-public";

export const dynamic = "force-dynamic";

export default async function ContactUsPage() {
  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const [{ config, branding, branches }, dealershipId] = await Promise.all([
    fetchPublicStorefrontContext(host),
    resolvePublicDealershipIdByHost(host),
  ]);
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

      <main className="flex-1">
        {/* Hero */}
        <section
          className="text-white py-12 px-4 sm:px-6 lg:px-8 border-b border-slate-800"
          style={{
            background: `linear-gradient(135deg, ${branding.accentColor}, ${branding.primaryColor})`,
          }}
        >
          <div className="max-w-5xl mx-auto space-y-2">
            <div className="text-xs font-bold uppercase tracking-widest text-white/80">
              {config.name}
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight">Contact Us</h1>
            <p className="text-sm sm:text-base text-white/90 max-w-2xl">
              Book a test drive, request a vehicle inspection, or speak directly with our sales team.
            </p>
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-5 gap-8">
          <div className="lg:col-span-3">
            <ContactFormClient
              dealershipId={dealershipId}
              dealershipName={config.name}
              primaryColor={branding.primaryColor}
            />
          </div>

          <aside className="lg:col-span-2 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
              <h2 className="text-base font-black tracking-tight">Direct Contact</h2>

              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Phone</div>
                    <a
                      href={`tel:${config.phone}`}
                      className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                    >
                      {config.phone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Opening Hours</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {branding.openingHours}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Licensed Motor Dealer</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {licence?.jurisdiction || "NSW"}{" "}
                      {branding.dealerLicenceNumber || licence?.number || "Verified"}
                      {branding.abn ? ` • ABN ${branding.abn}` : ""}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {branches.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-3">
                <h3 className="text-sm font-black tracking-tight">
                  {branches.length > 1 ? "Our Dealership Yards" : "Showroom Location"}
                </h3>
                <div className="space-y-3 text-xs">
                  {branches.map((b) => {
                    const addr = [b.address, b.suburb, b.state, b.postcode]
                      .filter(Boolean)
                      .join(", ");
                    return (
                      <div key={b.id} className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">{b.name}</div>
                          {addr && <div className="text-slate-500 dark:text-slate-400">{addr}</div>}
                          {b.phone && (
                            <a
                              href={`tel:${b.phone}`}
                              className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                            >
                              {b.phone}
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        </section>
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
