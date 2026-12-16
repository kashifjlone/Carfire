"use client";

import React from "react";
import {
  X,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Car,
} from "lucide-react";
import { formatAud, formatKm } from "@/lib/utils";
import type { Vehicle } from "@/lib/types/inventory";
import { calculateDaysInYard, type StockAgeingItem } from "@/lib/reports/ageing";

interface VehicleDetailModalProps {
  vehicle: Vehicle | null;
  ageingItem?: StockAgeingItem;
  canViewFinancials?: boolean;
  isDeleting?: boolean;
  onClose: () => void;
  onEdit: (vehicle: Vehicle) => void;
  onDelete: (vehicle: Vehicle) => void;
  onTogglePublication: (vehicleId: string, currentStatus: string) => void;
}

/**
 * Responsive detail modal displaying full vehicle row data with inline
 * Edit, Publish/Unpublish, and Delete actions.
 */
export function VehicleDetailModal({
  vehicle,
  ageingItem,
  canViewFinancials = true,
  isDeleting = false,
  onClose,
  onEdit,
  onDelete,
  onTogglePublication,
}: VehicleDetailModalProps) {
  if (!vehicle) return null;

  const isPublished = vehicle.publication_status === "published";
  const daysInYard = calculateDaysInYard(vehicle.created_at);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-detail-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Car className="w-4 h-4" />
              </span>
              <h3
                id="vehicle-detail-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate"
              >
                {vehicle.year} {vehicle.make} {vehicle.model}
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  vehicle.condition === "new"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {vehicle.condition || "used"}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                  isPublished
                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPublished ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {vehicle.publication_status}
              </span>
            </div>
            <p className="text-xs text-slate-500 capitalize mt-1">
              {vehicle.variant || "Standard"} • {vehicle.body_type} • {vehicle.transmission} •{" "}
              {vehicle.fuel_type}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close vehicle details"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs">
          {/* Pricing & Financials */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60">
              <div className="text-[11px] text-slate-500 font-medium">Drive-Away Price</div>
              <div className="text-base font-black text-blue-600 dark:text-blue-400 mt-0.5 tabular-nums">
                {formatAud(vehicle.total_price_cents)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 font-medium">Odometer</div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1 tabular-nums">
                {formatKm(vehicle.odometer_km)}
              </div>
            </div>

            {canViewFinancials && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 font-medium">Capital Locked</div>
                <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1 tabular-nums">
                  {ageingItem ? formatAud(ageingItem.capitalLockedCents) : "—"}
                </div>
              </div>
            )}

            {canViewFinancials && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 font-medium">Holding Cost</div>
                <div className="text-sm font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                  {ageingItem ? formatAud(ageingItem.accruedHoldingCostCents) : "—"}
                </div>
              </div>
            )}
          </div>

          {/* Core Vehicle Specifications */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">Stock Number</div>
              <div className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                {vehicle.stock_number}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 sm:col-span-2 md:col-span-2">
              <div className="text-[11px] text-slate-400 font-medium">VIN</div>
              <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5 break-all">
                {vehicle.vin}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">Days in Yard</div>
              <div className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                {daysInYard} days
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">Availability</div>
              <div className="font-bold text-slate-800 dark:text-slate-200 capitalize mt-0.5">
                {vehicle.availability.replace(/_/g, " ")}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">PPSR Title</div>
              <div className="mt-0.5">
                {vehicle.ppsr_status === "clear" ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Clear Title
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 capitalize">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    {vehicle.ppsr_status.replace(/_/g, " ")}
                  </span>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">Statutory Warranty</div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 uppercase mt-0.5">
                {vehicle.statutory_warranty_class.replace(/_/g, " ")}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">EGC Price</div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                {vehicle.egc_price_cents ? formatAud(vehicle.egc_price_cents) : "—"}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">Added On</div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {new Date(vehicle.created_at).toLocaleDateString("en-AU")}
              </div>
            </div>
          </div>

          {/* Description & Features */}
          {vehicle.public_description && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium mb-1">Public Description</div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {vehicle.public_description}
              </p>
            </div>
          )}

          {vehicle.features && vehicle.features.length > 0 && (
            <div>
              <div className="text-[11px] text-slate-400 font-medium mb-1.5">Features</div>
              <div className="flex flex-wrap gap-1.5">
                {vehicle.features.map((feat, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium"
                  >
                    {feat}
                  </span>
                ))}
              </div>
            </div>
          )}

          {vehicle.imperfections && vehicle.imperfections.length > 0 && (
            <div>
              <div className="text-[11px] text-slate-400 font-medium mb-1.5">
                Disclosed Imperfections
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-slate-600 dark:text-slate-300">
                {vehicle.imperfections.map((imp, idx) => (
                  <li key={idx}>{imp}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onTogglePublication(vehicle.id, vehicle.publication_status)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                isPublished
                  ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
              }`}
            >
              {isPublished ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Unpublish</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Publish Online</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(vehicle);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              disabled={isDeleting}
              onClick={() => {
                onClose();
                onDelete(vehicle);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-bold transition disabled:opacity-50"
            >
              {isDeleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Delete</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
