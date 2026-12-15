import React from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { ShieldCheck, Award, Clock, Phone, ArrowRight, CheckCircle2, FileCheck } from "lucide-react";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";
import { fetchPublicStorefrontContext } from "@/lib/website/tenant-public";

export const dynamic = "force-dynamic";

export default async function AboutUsPage() {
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

      <main className="flex-1">
        {/* Hero */}
        <section
          className="text-white py-14 px-4 sm:px-6 lg:px-8 border-b border-slate-800"
          style={{
            background: `linear-gradient(135deg, ${branding.accentColor}, ${branding.primaryColor})`,
          }}
        >
          <div className="max-w-5xl mx-auto space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold uppercase tracking-wider">
              <Award className="w-3.5 h-3.5" />
              <span>About {config.name}</span>
            </span>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight max-w-3xl">
              {branding.heroHeadline}
            </h1>
            <p className="text-sm sm:text-base text-white/90 max-w-2xl leading-relaxed">
              {branding.aboutText ||
                "Licensed Australian motor dealer committed to transparent drive-away pricing and verified vehicle histories."}
            </p>
          </div>
        </section>

        {/* Core Pillars & Dealership Details */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
              <h2 className="text-xl font-black tracking-tight">Our Promise to Australian Buyers</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {branding.heroSubheadline}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {[
                  {
                    title: "Single Drive-Away Pricing",
                    desc: "Full ACL s 48 drive-away pricing including stamp duty and statutory charges.",
                  },
                  {
                    title: "Verified PPSR History",
                    desc: "Every vehicle undergoes PPSR verification against finance owing or write-off status.",
                  },
                  {
                    title: "New & Used Selection",
                    desc: "Curated range of brand-new and quality pre-owned cars ready for immediate delivery.",
                  },
                  {
                    title: "Fair Trade-In Appraisals",
                    desc: "Fast, transparent valuations on your current vehicle toward your next upgrade.",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>{item.title}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/storefront"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition shadow-sm"
              >
                <span>Browse All Vehicles</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold transition"
              >
                <span>Read Buying Guides &amp; Blog</span>
              </Link>
            </div>
          </div>

          {/* Sidebar Info Card */}
          <aside className="space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
              <h3 className="text-base font-black tracking-tight">Dealership Details</h3>

              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Opening Hours</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {branding.openingHours}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Sales &amp; Enquiries</div>
                    <a
                      href={`tel:${config.phone}`}
                      className="text-blue-600 dark:text-blue-400 font-semibold hover:underline mt-0.5 inline-block"
                    >
                      {config.phone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Motor Dealer Licence</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {licence?.jurisdiction || "NSW"}{" "}
                      {branding.dealerLicenceNumber || licence?.number || "Verified"}
                    </div>
                  </div>
                </div>

                {branding.abn && (
                  <div className="flex items-start gap-2.5">
                    <FileCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">ABN</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        {branding.abn}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </section>
      </main>

      <PoweredByCarfire />
    </div>
  );
}
