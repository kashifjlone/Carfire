"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Copy, Check, ExternalLink, Download, Share2 } from "lucide-react";
import type { Vehicle } from "@/lib/types/inventory";
import { formatAud, formatKm } from "@/lib/utils";

interface FbMarketplaceModalProps {
  vehicle: Vehicle | null;
  dealershipName?: string;
  dealerPhone?: string;
  onClose: () => void;
}

export function FbMarketplaceModal({
  vehicle,
  dealershipName,
  dealerPhone,
  onClose,
}: FbMarketplaceModalProps) {
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://carfire-australia.vercel.app";

  const listingText = useMemo(() => {
    if (!vehicle) return "";
    const title = `${vehicle.year} ${vehicle.make} ${vehicle.model}${vehicle.variant ? ` ${vehicle.variant}` : ""}`;
    const price = formatAud(vehicle.total_price_cents);
    const lines = [
      `${title} — ${price} Drive Away`,
      "",
      `• Odometer: ${formatKm(vehicle.odometer_km)}`,
      `• Transmission: ${vehicle.transmission.toUpperCase()}`,
      `• Fuel Type: ${vehicle.fuel_type.toUpperCase()}`,
      `• Body: ${vehicle.body_type.toUpperCase()}`,
      `• Stock #: ${vehicle.stock_number}`,
      vehicle.ppsr_status === "clear" ? "• PPSR: Clear Certificate Included" : null,
      "",
      vehicle.public_description ||
        `Inspected & ready for immediate delivery${dealershipName ? ` at ${dealershipName}` : ""}.`,
      "",
      `View full details & book a test drive: ${origin}/vehicles/${vehicle.slug}`,
      dealerPhone ? `Call / SMS: ${dealerPhone}` : null,
    ].filter((line): line is string => line !== null);

    return lines.join("\n");
  }, [vehicle, dealershipName, dealerPhone, origin]);

  const coverPhotoUrl = useMemo(() => {
    if (!vehicle?.cover_image_key) return null;
    if (vehicle.cover_image_key.startsWith("http")) return vehicle.cover_image_key;
    return `https://media.platform.com.au/${vehicle.cover_image_key}`;
  }, [vehicle]);

  useEffect(() => {
    if (!vehicle || !listingText) return;
    navigator.clipboard
      ?.writeText(listingText)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      })
      .catch(() => {
        // User can still click Copy manually
      });
  }, [vehicle, listingText]);

  if (!vehicle) return null;

  const handleManualCopy = async () => {
    try {
      await navigator.clipboard.writeText(listingText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight">
                Post to Facebook Marketplace (Free)
              </h3>
              <p className="text-xs text-slate-500">
                1-click formatted listing text — zero account ban risk.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <textarea
          readOnly
          rows={10}
          value={listingText}
          className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 p-3.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleManualCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-600">Copied Listing Text</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Text</span>
              </>
            )}
          </button>

          {coverPhotoUrl && (
            <a
              href={coverPhotoUrl}
              download={`${vehicle.slug}.webp`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>Open Cover Photo</span>
            </a>
          )}

          <a
            href="https://www.facebook.com/marketplace/create/vehicle"
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm"
          >
            <span>Open FB Marketplace</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
