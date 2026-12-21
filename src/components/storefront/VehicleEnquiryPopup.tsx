"use client";

import React, { useEffect, useState } from "react";
import { X, MessageSquare } from "lucide-react";
import { formatAud } from "@/lib/utils";
import { VehicleEnquiryForm } from "@/components/storefront/VehicleEnquiryForm";

interface VehicleEnquiryPopupProps {
  dealershipId?: string;
  vehicleId: string;
  vehicleTitle: string;
  stockNumber: string;
  totalPriceCents: number;
  delayMs?: number;
}

/**
 * Responsive enquiry popup triggered after 20 seconds on a vehicle listing page
 * (e.g. after scanning a windscreen QR code or browsing the VDP).
 */
export function VehicleEnquiryPopup({
  dealershipId,
  vehicleId,
  vehicleTitle,
  stockNumber,
  totalPriceCents,
  delayMs = 20000,
}: VehicleEnquiryPopupProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const storageKey = `carfire_vdp_enquiry_dismissed_${vehicleId}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === "1") {
        return;
      }
    } catch {
      // Ignore storage errors
    }

    const timer = window.setTimeout(() => {
      setIsOpen(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [vehicleId, delayMs]);

  const handleClose = () => {
    setIsOpen(false);
    try {
      window.sessionStorage.setItem(`carfire_vdp_enquiry_dismissed_${vehicleId}`, "1");
    } catch {
      // Ignore storage errors
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vdp-enquiry-popup-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-bold uppercase tracking-wider mb-1">
              <MessageSquare className="w-3 h-3" />
              <span>Interested in this vehicle?</span>
            </div>
            <h3
              id="vdp-enquiry-popup-title"
              className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 leading-snug truncate"
            >
              {vehicleTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Stock #{stockNumber} •{" "}
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {formatAud(totalPriceCents)} Drive Away
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close enquiry popup"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto">
          <VehicleEnquiryForm
            dealershipId={dealershipId}
            vehicleId={vehicleId}
            vehicleTitle={vehicleTitle}
            stockNumber={stockNumber}
            onSubmitted={() => {
              try {
                window.sessionStorage.setItem(
                  `carfire_vdp_enquiry_dismissed_${vehicleId}`,
                  "1"
                );
              } catch {
                // Ignore storage errors
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
