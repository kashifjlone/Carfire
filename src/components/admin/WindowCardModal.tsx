"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Printer,
  QrCode,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Phone,
  MapPin,
  Car,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import {
  buildVehicleQuoteWhatsAppMessage,
  buildWhatsAppShareUrl,
} from "@/lib/whatsapp/share";
import type { Vehicle } from "@/lib/types/inventory";
import type { AustralianState } from "@/lib/types/compliance";
import type { StorefrontBranding } from "@/lib/branding/schema";
import { buildWindowCardData, generateQrCodeSvg } from "@/lib/compliance/window-card";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";
import { formatAud, formatKm } from "@/lib/utils";

interface WindowCardModalProps {
  vehicle: Vehicle | null;
  isOpen: boolean;
  onClose: () => void;
  branding?: StorefrontBranding;
  dealershipName?: string;
  dealerPhone?: string;
  dealerAddress?: string;
}

export function WindowCardModal({
  vehicle,
  isOpen,
  onClose,
  branding,
  dealershipName,
  dealerPhone,
  dealerAddress,
}: WindowCardModalProps) {
  const [selectedState, setSelectedState] = useState<AustralianState>("NSW");
  const [qrSvg, setQrSvg] = useState<string>("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://carfire-australia.vercel.app";

  const resolvedDealerName =
    branding?.legalEntityName?.trim() ||
    dealershipName?.trim() ||
    "Licensed Motor Dealership";
  const resolvedLicence = branding?.dealerLicenceNumber?.trim() || "MD #089123";
  const resolvedPhone = dealerPhone?.trim() || "(02) 9876 5432";
  const resolvedAddress = dealerAddress?.trim() || "Main Showroom, NSW";
  const watermarkLabel =
    vehicle?.availability === "sold"
      ? "SOLD"
      : branding?.watermarkText?.trim() || "";

  const cardData = vehicle
    ? buildWindowCardData(vehicle, {
        dealershipName: resolvedDealerName,
        licenceNumber: resolvedLicence,
        phone: resolvedPhone,
        address: resolvedAddress,
        state: selectedState,
        baseUrl: origin,
      })
    : null;

  useEffect(() => {
    let active = true;
    if (isOpen && cardData?.vdpUrl) {
      generateQrCodeSvg(cardData.vdpUrl)
        .then((svg) => {
          if (active) setQrSvg(svg);
        })
        .catch(() => {
          if (active) setQrSvg("");
        });
    }
    return () => {
      active = false;
    };
  }, [isOpen, cardData?.vdpUrl]);

  if (!mounted || !isOpen || !vehicle || !cardData) return null;

  const handlePrint = () => {
    document.body.classList.add("printing-window-card");
    const cleanup = () => {
      document.body.classList.remove("printing-window-card");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
  };

  return createPortal(
    <div
      id="window-card-print-root"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm print:static print:bg-white print:p-0"
    >
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-slate-900 dark:text-slate-100 print:max-h-none print:max-w-none print:shadow-none print:border-none print:rounded-none print:p-0 print:overflow-visible print:bg-white print:text-slate-900">
        {/* Modal Toolbar (Hidden when printing) */}
        <div className="space-y-3 pb-4 mb-6 border-b border-slate-200 dark:border-slate-800 print:hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-base sm:text-lg leading-tight">
                  Printable Windscreen Window Card
                </h2>
                <p className="text-xs text-slate-500">
                  A4 Yard Display • ACL s 48 Single Price &amp; Live QR Code
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Window Card"
              className="p-2 rounded-xl bg-slate-100/80 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/80 dark:hover:bg-slate-700 transition shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Jurisdiction State"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value as AustralianState)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none"
            >
              <option value="NSW">NSW (Form 5 Windscreen Notice)</option>
              <option value="VIC">VIC (Form 4 LMCT Particulars)</option>
              <option value="QLD">QLD (Form 12 Statutory Notice)</option>
            </select>

            <a
              href={buildWhatsAppShareUrl({
                message: buildVehicleQuoteWhatsAppMessage({
                  vehicleTitle: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
                  stockNumber: vehicle.stock_number,
                  totalPriceCents: vehicle.total_price_cents,
                  dealershipName: resolvedDealerName,
                  vdpUrl: cardData.vdpUrl,
                }),
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-sm"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>Share Quote</span>
            </a>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print A4 Window Card</span>
            </button>
          </div>
        </div>

        {/* Printable A4 Windscreen Sheet */}
        <div className="relative overflow-hidden border-2 border-slate-900 rounded-2xl p-6 sm:p-8 bg-white text-slate-900 space-y-5 print:border-2 print:rounded-xl print:p-6">
          {/* Optional Print Watermark */}
          {watermarkLabel && (
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-10"
            >
              <span className="-rotate-25 text-6xl sm:text-7xl font-black tracking-widest uppercase text-slate-900/[0.07] border-4 border-slate-900/[0.09] px-8 py-3 rounded-2xl">
                {watermarkLabel}
              </span>
            </div>
          )}

          {/* Optional Dealership Letterhead Banner */}
          {branding?.invoiceHeaderUrl && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.invoiceHeaderUrl}
                alt={`${resolvedDealerName} Letterhead`}
                className="w-full max-h-24 object-contain mx-auto"
              />
            </div>
          )}

          {/* Dealership & Statutory Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-slate-900">
            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-widest text-blue-700"
                style={branding?.primaryColor ? { color: branding.primaryColor } : undefined}
              >
                {cardData.formTitle}
              </div>
              <div className="text-xl font-black tracking-tight text-slate-900 mt-0.5">
                {resolvedDealerName}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 mt-1">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {resolvedAddress}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" />
                  {resolvedPhone}
                </span>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="inline-block px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-mono font-bold">
                {cardData.licenceLabel}
              </div>
              <div className="text-xs font-mono font-bold text-slate-600 mt-1.5">
                Stock #: {vehicle.stock_number}
              </div>
            </div>
          </div>

          {/* Vehicle Hero Title & ACL s 48 Drive-Away Price */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-2xl p-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                <Car className="w-4 h-4 text-blue-600" />
                <span>{vehicle.year} • {vehicle.body_type}</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950">
                {vehicle.year} {vehicle.make} {vehicle.model}
              </h3>
              {vehicle.variant && (
                <div className="text-sm font-semibold text-slate-600 mt-0.5">{vehicle.variant}</div>
              )}
            </div>

            <div className="bg-blue-700 text-white rounded-2xl px-5 py-3.5 text-left sm:text-right shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-widest text-blue-100">
                ACL Single Price • Drive Away
              </div>
              <div className="text-3xl sm:text-4xl font-black tracking-tight leading-none mt-1">
                {formatAud(vehicle.total_price_cents)}
              </div>
              {vehicle.egc_price_cents && (
                <div className="text-[10px] text-blue-100 mt-1">
                  Excl. Govt. Charges: {formatAud(vehicle.egc_price_cents)}
                </div>
              )}
            </div>
          </div>

          {/* Core Vehicle Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10px] uppercase font-bold text-slate-400">Odometer</div>
              <div className="text-sm font-black text-slate-900 mt-0.5">{formatKm(vehicle.odometer_km)}</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10px] uppercase font-bold text-slate-400">Transmission</div>
              <div className="text-sm font-black text-slate-900 capitalize mt-0.5">{vehicle.transmission}</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10px] uppercase font-bold text-slate-400">Fuel Type</div>
              <div className="text-sm font-black text-slate-900 capitalize mt-0.5">{vehicle.fuel_type}</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10px] uppercase font-bold text-slate-400">Body Style</div>
              <div className="text-sm font-black text-slate-900 uppercase mt-0.5">{vehicle.body_type}</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white col-span-2">
              <div className="text-[10px] uppercase font-bold text-slate-400">VIN (17-Character Identifier)</div>
              <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">{vehicle.vin}</div>
            </div>
          </div>

          {/* Key Features */}
          {vehicle.features && vehicle.features.length > 0 && (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Key Vehicle Highlights
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {vehicle.features.slice(0, 8).map((feat) => (
                  <div key={feat} className="flex items-center gap-1.5 text-slate-800 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Statutory Warranty & PPSR Compliance Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div
              className={`p-3.5 rounded-xl border ${
                cardData.warranty.isEligible
                  ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                  : "bg-amber-50 border-amber-200 text-amber-950"
              }`}
            >
              <div className="font-black uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{cardData.warranty.warrantyClass}</span>
              </div>
              <div className="mt-1 text-[11px] leading-relaxed">{cardData.warranty.summaryText}</div>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                cardData.hasClearPpsr
                  ? "bg-blue-50 border-blue-200 text-blue-950"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              <div className="font-black uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                {cardData.hasClearPpsr ? (
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>PPSR & NEVDIS Verification</span>
              </div>
              <div className="mt-1 text-[11px] leading-relaxed">{cardData.ppsrBuyerCopy}</div>
            </div>
          </div>

          {/* QR Code Scan-to-Buy Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
            <div className="space-y-1 text-center sm:text-left">
              <div className="text-xs font-black uppercase tracking-wider text-blue-700">
                Scan With Your Phone Camera
              </div>
              <div className="text-sm font-bold text-slate-900">
                View Full Gallery, Finance Calculator & Instant WhatsApp Chat
              </div>
              <div className="text-[11px] text-slate-500 font-mono break-all">{cardData.vdpUrl}</div>
              <div className="text-[10px] text-slate-500 pt-1">
                {cardData.warranty.coolingOffPeriod}
              </div>
            </div>

            <div
              data-testid="window-card-qr"
              className="w-28 h-28 bg-white p-1.5 rounded-xl border border-slate-200 shrink-0 flex items-center justify-center"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          </div>

          <div className="text-center pt-1">
            <PoweredByCarfire />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
