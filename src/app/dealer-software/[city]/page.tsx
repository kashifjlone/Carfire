import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check, ArrowRight, ShieldCheck, Zap, Car } from "lucide-react";
import { AUSTRALIAN_CITY_SEO, getAustralianCitySeo } from "@/lib/seo/cities";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";

export function generateStaticParams() {
  return AUSTRALIAN_CITY_SEO.map((c) => ({ city: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string }>;
}): Promise<Metadata> {
  const { city: slug } = await params;
  const city = getAustralianCitySeo(slug);
  if (!city) {
    return { title: "Used Car Dealership Software | Carfire Australia" };
  }
  return {
    title: city.title,
    description: city.description,
  };
}

export default async function CityDealerSoftwarePage({
  params,
}: {
  params: Promise<{ city: string }>;
}) {
  const { city: slug } = await params;
  const city = getAustralianCitySeo(slug);
  if (!city) notFound();

  const otherCities = AUSTRALIAN_CITY_SEO.filter((c) => c.slug !== city.slug);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-black text-lg">
            <Car className="w-5 h-5 text-blue-600" />
            <span>Carfire Australia</span>
          </Link>
          <div className="flex items-center gap-3 text-xs font-bold">
            <Link href="/get-quote" className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
              Request Demo
            </Link>
            <Link href="/onboarding" className="px-4 py-2 rounded-xl bg-blue-600 text-white">
              Start 14-Day Free Trial
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-14 space-y-12">
        <div className="space-y-4 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {city.cityName}, {city.state} • {city.regulator} Ready
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Used Car Dealership Software in {city.cityName}, {city.state}
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed">
            Built for independent car yards across {city.localHubs}. Launch a sub-second storefront,
            stay 100% compliant with {city.licenceTerm}, and capture WhatsApp &amp; Finance leads.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link
              href="/onboarding"
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <span>Launch Your {city.cityName} Yard</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/storefront"
              className="px-6 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold"
            >
              Preview Live Storefront
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
            <Zap className="w-6 h-6 text-blue-600" />
            <h2 className="font-bold text-base">Sub-Second Mobile Storefronts</h2>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Custom `.com.au` domain + SSL</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Cloudflare R2 high-res galleries</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Google-indexed make &amp; model pages</span>
              </li>
            </ul>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <h2 className="font-bold text-base">{city.state} Compliance Built-In</h2>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>ACL s 48 single drive-away pricing</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{city.licenceTerm}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>ATO BAS Margin Scheme ledger</span>
              </li>
            </ul>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
            <Car className="w-6 h-6 text-purple-600" />
            <h2 className="font-bold text-base">Legacy DMS &amp; CSV Migration</h2>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>1-click CSV stock &amp; photo import</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Facebook AIA &amp; Carsales feeds</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Leads Kanban + Two-Way SMS</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap gap-4">
            <span>Other Australian Hubs:</span>
            {otherCities.map((c) => (
              <Link key={c.slug} href={`/dealer-software/${c.slug}`} className="text-blue-600 hover:underline font-semibold">
                {c.cityName} ({c.state})
              </Link>
            ))}
          </div>
          <PoweredByCarfire />
        </div>
      </main>
    </div>
  );
}
