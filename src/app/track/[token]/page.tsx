import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ShieldCheck, Car, Receipt, ArrowLeft } from "lucide-react";
import { resolvePublicDealTracking } from "@/lib/tracking/deal-tracker";
import { formatAud } from "@/lib/utils";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";

export const dynamic = "force-dynamic";

export default async function PublicDealTrackingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const info = await resolvePublicDealTracking(token);

  if (!info) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4 text-slate-900 dark:text-slate-100">
      <div className="max-w-xl mx-auto space-y-6">
        <Link
          href="/storefront"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Storefront</span>
        </Link>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{info.statusLabel}</span>
              </span>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight mt-3">
                {info.dealershipName}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">{info.branchName}</p>
            </div>

            <div className="text-right text-xs">
              <div className="text-slate-400">Reference</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {info.invoiceNumber}
              </div>
              <div className="text-slate-400 mt-1">{info.saleDate}</div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <Car className="w-4 h-4 text-blue-600" />
              <span>Vehicle Summary</span>
            </div>
            <div className="text-lg font-black">{info.vehicleTitle}</div>
            <div className="flex flex-wrap gap-4 text-xs text-slate-500 font-mono">
              <span>Stock #: {info.stockNumber}</span>
              <span>VIN: {info.vin}</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 mb-2">
              <Receipt className="w-4 h-4 text-emerald-600" />
              <span>ACL s 48 Drive-Away Summary</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Drive-Away Price:</span>
              <span className="font-bold">{formatAud(info.driveAwayTotalCents)}</span>
            </div>
            {info.tradeInAllowanceCents > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Trade-In Allowance:</span>
                <span className="font-bold">-{formatAud(info.tradeInAllowanceCents)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-sm font-black">
              <span>Net Balance:</span>
              <span>{formatAud(info.netPayableCents)}</span>
            </div>
            <div className="text-[11px] text-slate-400 pt-1">
              Payment Method: {info.paymentMethod}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-blue-50/70 dark:bg-blue-950/30 p-3 rounded-xl border border-blue-200/70 dark:border-blue-900">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              Transparent Drive-Away Pricing under Australian Consumer Law (ACL s 48).
            </span>
          </div>
        </div>

        <div className="flex justify-center">
          <PoweredByCarfire />
        </div>
      </div>
    </main>
  );
}
