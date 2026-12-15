import React from "react";
import { headers } from "next/headers";
import { Banknote, ShieldCheck, Clock } from "lucide-react";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { TradeInAppraisalWidget } from "@/components/storefront/TradeInAppraisalWidget";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";
import { fetchPublicStorefrontContext } from "@/lib/website/tenant-public";

export const dynamic = "force-dynamic";

export default async function SellYourCarPage() {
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
        {/* Hero Banner */}
        <section
          className="text-white py-12 px-4 sm:px-6 lg:px-8 border-b border-slate-800"
          style={{
            background: `linear-gradient(135deg, ${branding.accentColor}, ${branding.primaryColor})`,
          }}
        >
          <div className="max-w-4xl mx-auto space-y-3 text-center">
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
              Sell Your Car to {config.name}
            </h1>
            <p className="text-sm sm:text-base text-white/90 max-w-2xl mx-auto">
              Skip private-sale tyre-kickers. Submit your rego, kilometres, and photos for a fast,
              obligation-free offer — paid directly via Australian bank EFT.
            </p>
          </div>
        </section>

        {/* Trust Highlights */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            {
              icon: Clock,
              title: "Same-Day Appraisal",
              desc: "Quick indicative valuation online followed by our buyer team review.",
            },
            {
              icon: Banknote,
              title: "Fast EFT Payout",
              desc: "Direct Australian bank transfer upon inspection and paperwork.",
            },
            {
              icon: ShieldCheck,
              title: "Licensed Dealer",
              desc: "Safe, regulated handover with finance payout & rego transfer handled.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-start gap-3"
              >
                <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold">{item.title}</div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Appraisal Form */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
          <TradeInAppraisalWidget
            mode="sell_direct"
            vehicleTitle={config.name}
            vehiclePriceCents={0}
          />
        </section>
      </main>

      <PoweredByCarfire />
    </div>
  );
}
