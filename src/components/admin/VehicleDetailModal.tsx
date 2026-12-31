"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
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
  Camera,
  ChevronLeft,
  ChevronRight,
  Receipt,
  Share2,
  Lock,
} from "lucide-react";
import { formatAud, formatKm } from "@/lib/utils";
import type { Vehicle } from "@/lib/types/inventory";
import { calculateDaysInYard, type StockAgeingItem } from "@/lib/reports/ageing";
import { getVehicleEditDetailsAction } from "@/lib/inventory/actions";

const R2_PUBLIC_BASE = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev"
).replace(/\/+$/, "");

function resolveMediaUrl(key: string): string {
  return key.startsWith("http") ? key : `${R2_PUBLIC_BASE}/${key.replace(/^\/+/, "")}`;
}

interface VehicleDetailModalProps {
  vehicle: Vehicle | null;
  dealershipId: string;
  ageingItem?: StockAgeingItem;
  canViewFinancials?: boolean;
  metaSocialEnabled?: boolean;
  isDeleting?: boolean;
  onClose: () => void;
  onEdit: (vehicle: Vehicle) => void;
  onDelete: (vehicle: Vehicle) => void;
  onCreateDeal?: (vehicle: Vehicle) => void;
  onTogglePublication: (vehicleId: string, currentStatus: string) => void;
}

/**
 * Responsive detail modal displaying full vehicle row data with inline
 * Edit, Publish/Unpublish, and Delete actions.
 */
export function VehicleDetailModal({
  vehicle,
  dealershipId,
  ageingItem,
  canViewFinancials = true,
  metaSocialEnabled = true,
  isDeleting = false,
  onClose,
  onEdit,
  onDelete,
  onCreateDeal,
  onTogglePublication,
}: VehicleDetailModalProps) {
  const [photos, setPhotos] = useState<Array<{ id: string; key: string; previewUrl: string }>>([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  useEffect(() => {
    if (!vehicle) {
      setPhotos([]);
      setActivePhotoIndex(0);
      return;
    }

    let cancelled = false;
    setActivePhotoIndex(0);
    const fallback = vehicle.cover_image_key
      ? [
          {
            id: "cover",
            key: vehicle.cover_image_key,
            previewUrl: resolveMediaUrl(vehicle.cover_image_key),
          },
        ]
      : [];
    setPhotos(fallback);
    setLoadingPhotos(true);

    getVehicleEditDetailsAction({ dealershipId, vehicleId: vehicle.id })
      .then((res) => {
        if (cancelled) return;
        setLoadingPhotos(false);
        if (res.success && res.data && res.data.media.length > 0) {
          setPhotos(res.data.media);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingPhotos(false);
      });

    return () => {
      cancelled = true;
    };
  }, [vehicle, dealershipId]);

  if (!vehicle) return null;

  const isPublished = vehicle.publication_status === "published";
  const daysInYard = calculateDaysInYard(vehicle.created_at);
  const activePhoto = photos[activePhotoIndex] || photos[0] || null;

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
        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* Vehicle Gallery Photos */}
          {activePhoto ? (
            <div className="space-y-2">
              <div className="relative rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 h-48 sm:h-60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePhoto.previewUrl}
                  alt={`${vehicle.year} ${vehicle.make} ${vehicle.model} photo ${activePhotoIndex + 1}`}
                  className="w-full h-full object-cover"
                />

                <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-bold backdrop-blur-sm">
                  {activePhotoIndex + 1} / {photos.length}
                </div>

                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActivePhotoIndex((prev) => (prev - 1 + photos.length) % photos.length)
                      }
                      aria-label="Previous photo"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white flex items-center justify-center transition"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIndex((prev) => (prev + 1) % photos.length)}
                      aria-label="Next photo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white flex items-center justify-center transition"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {photos.length > 1 && (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {photos.map((p, idx) => (
                    <button
                      key={p.id || p.key}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`relative aspect-[4/3] rounded-lg overflow-hidden border-2 transition ${
                        idx === activePhotoIndex
                          ? "border-blue-600 ring-2 ring-blue-500/30"
                          : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.previewUrl}
                        alt={`Thumbnail ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
              <div className="flex items-center gap-2">
                {loadingPhotos ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-500 shrink-0" />
                ) : (
                  <Camera className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span>
                  {loadingPhotos
                    ? "Loading vehicle photos..."
                    : "No vehicle photos uploaded yet."}
                </span>
              </div>
              {!loadingPhotos && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(vehicle);
                  }}
                  className="text-blue-600 dark:text-blue-400 font-bold hover:underline shrink-0"
                >
                  Upload via Edit →
                </button>
              )}
            </div>
          )}

          {/* Top Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60">
              <div className="text-[10px] text-slate-500 font-medium">Drive-Away Price</div>
              <div className="text-sm sm:text-base font-black text-blue-600 dark:text-blue-400 mt-0.5 tabular-nums">
                {formatAud(vehicle.total_price_cents)}
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[10px] text-slate-500 font-medium">Odometer</div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                {formatKm(vehicle.odometer_km)}
              </div>
            </div>

            {canViewFinancials && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500 font-medium">Capital Locked</div>
                <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                  {ageingItem ? formatAud(ageingItem.capitalLockedCents) : "—"}
                </div>
              </div>
            )}

            {canViewFinancials && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[10px] text-slate-500 font-medium">Holding Cost</div>
                <div className="text-sm font-bold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                  {ageingItem ? formatAud(ageingItem.accruedHoldingCostCents) : "—"}
                </div>
              </div>
            )}
          </div>

          {/* Specifications in Clean Horizontal Rows */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-y sm:divide-y-0 divide-slate-100 dark:divide-slate-800">
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium">Stock Number</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{vehicle.stock_number}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium shrink-0">VIN</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {vehicle.vin}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-y sm:divide-y-0 divide-slate-100 dark:divide-slate-800">
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium">Days in Yard</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{daysInYard} days</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium">Availability</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 capitalize">
                  {vehicle.availability.replace(/_/g, " ")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-y sm:divide-y-0 divide-slate-100 dark:divide-slate-800">
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium">PPSR Title</span>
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
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium">Statutory Warranty</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 uppercase">
                  {vehicle.statutory_warranty_class.replace(/_/g, " ")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-y sm:divide-y-0 divide-slate-100 dark:divide-slate-800">
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium">EGC Price</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {vehicle.egc_price_cents ? formatAud(vehicle.egc_price_cents) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-slate-400 font-medium">Added On</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {new Date(vehicle.created_at).toLocaleDateString("en-AU")}
                </span>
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

            {isPublished && (
              <Link
                href={`/admin/marketing/social?vehicle=${encodeURIComponent(vehicle.id)}`}
                onClick={onClose}
                title={
                  metaSocialEnabled
                    ? "Post this vehicle to Facebook & Instagram"
                    : "Upgrade to Growth or Scale to unlock Facebook & Instagram posting"
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition shadow-sm ${
                  metaSocialEnabled
                    ? "bg-gradient-to-r from-blue-600 to-pink-600 hover:from-blue-700 hover:to-pink-700 text-white"
                    : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                }`}
              >
                {metaSocialEnabled ? (
                  <Share2 className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span>Post FB / IG</span>
                {!metaSocialEnabled && (
                  <span className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-black uppercase">
                    Pro
                  </span>
                )}
              </Link>
            )}

            {onCreateDeal && vehicle.availability !== "sold" && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateDeal(vehicle);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Quote / Sell</span>
              </button>
            )}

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
