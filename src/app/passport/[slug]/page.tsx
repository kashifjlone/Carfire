import React from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ShieldCheck, ShieldAlert, Car, ArrowRight, CheckCircle2, FileText } from "lucide-react";
import { fetchStorefrontVehicleBySlug } from "@/lib/supabase/queries";
import { fetchStorefrontBrandingByHost } from "@/lib/branding/actions";
import { calculateStatutoryWarranty } from "@/lib/compliance/warranty-calculator";
import { formatAud, formatKm } from "@/lib/utils";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";
import type { AustralianState } from "@/lib/types/compliance";

export const dynamic = "force-dynamic";

export default async function VehiclePassportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";

  const [vehicle, branding] = await Promise.all([
    fetchStorefrontVehicleBySlug(host, slug),
    fetchStorefrontBrandingByHost(host),
  ]);

  if (!vehicle) {
    notFound();
  }

  const state = ((vehicle.branch?.state as AustralianState) || "NSW");
  const warranty = calculateStatutoryWarranty({
    state,
    year: vehicle.year,
    odometerKm: vehicle.odometer_km,
    bodyType: vehicle.body_type,
  });

  const baseDomain = (
    process.env.R2_PUBLIC_DOMAIN ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev"
  ).replace(/\/+$/, "");

  const firstKey = vehicle.media?.[0]?.storage_key;
  const coverUrl = firstKey
    ? firstKey.startsWith("http")
      ? firstKey
      : `${baseDomain}/${firstKey}`
    : "/images/placeholder-car.svg";

  const isClearPpsr = vehicle.ppsr_summary?.status === "clear";
  const title = `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.variant || ""}`.trim();

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        {/* Top Passport Header */}
        <div
          className="rounded-2xl p-4 text-white flex items-center justify-between shadow-sm"
          style={{ backgroundColor: branding.accentColor }}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <Car className="w-4 h-4" />
            <span>Verified Vehicle Passport</span>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/15">
            {state} Statutory Notice
          </span>
        </div>

        {/* Main Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-md">
          <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
          </div>

          <div className="p-6 space-y-5">
            <div>
              <h1 className="text-xl font-black tracking-tight">{title}</h1>
              <div className="text-xs text-slate-500 mt-0.5">
                Stock #{vehicle.stock_number} • {formatKm(vehicle.odometer_km)}
              </div>
            </div>

            {/* ACL s 48 Primary Drive-Away Price */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Drive-Away Price (ACL s 48)
              </div>
              <div className="text-3xl font-black mt-0.5" style={{ color: branding.primaryColor }}>
                {formatAud(vehicle.price.total_drive_away_cents)}
              </div>
              {vehicle.price.egc_cents && (
                <div className="text-xs text-slate-500 mt-1">
                  Excl. Govt Charges: {formatAud(vehicle.price.egc_cents)}
                </div>
              )}
            </div>

            {/* PPSR & Title Status */}
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                isClearPpsr
                  ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900"
                  : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900"
              }`}
            >
              {isClearPpsr ? (
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div className="text-xs space-y-1">
                <div className="font-bold">
                  {isClearPpsr ? "PPSR Title Check: Clear Title Recorded" : "PPSR Check Pending / Ask Dealer"}
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isClearPpsr
                    ? "PPSR search completed prior to sale listing. Ask the dealer for the full AFSA PPSR & NEVDIS certificate copy."
                    : "Contact the selling dealer to confirm the latest AFSA PPSR & NEVDIS certificate prior to contract."}
                </p>
              </div>
            </div>

            {/* Statutory Warranty */}
            <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold">{warranty.warrantyClass}</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {warranty.summaryText}
                </p>
              </div>
            </div>

            {/* Vehicle Particulars */}
            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-slate-400">VIN</div>
                <div className="font-mono font-semibold">{vehicle.vin}</div>
              </div>
              <div>
                <div className="text-slate-400">Transmission</div>
                <div className="font-semibold capitalize">{vehicle.transmission}</div>
              </div>
              <div>
                <div className="text-slate-400">Fuel Type</div>
                <div className="font-semibold capitalize">{vehicle.fuel_type}</div>
              </div>
              <div>
                <div className="text-slate-400">Branch</div>
                <div className="font-semibold">{vehicle.branch?.name || "Main Yard"}</div>
              </div>
            </div>

            {/* CTA */}
            <Link
              href={`/vehicles/${vehicle.slug}`}
              className="w-full py-3 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
              style={{ backgroundColor: branding.primaryColor }}
            >
              <FileText className="w-4 h-4" />
              <span>View Full Photo Gallery &amp; Enquire</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div className="text-center pt-2">
          <PoweredByCarfire />
        </div>
      </div>
    </div>
  );
}
