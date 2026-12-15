"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { QrCode, Search, ExternalLink } from "lucide-react";
import type { Vehicle } from "@/lib/types/inventory";
import type { StorefrontBranding } from "@/lib/branding/schema";
import { formatAud, formatKm } from "@/lib/utils";
import { WindowCardModal } from "@/components/admin/WindowCardModal";

interface WindowCardHubClientProps {
  vehicles: Vehicle[];
  branding: StorefrontBranding;
  dealershipName: string;
}

export function WindowCardHubClient({
  vehicles,
  branding,
  dealershipName,
}: WindowCardHubClientProps) {
  const [search, setSearch] = useState("");
  const [activeVehicle, setActiveVehicle] = useState<Vehicle | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        `${v.year} ${v.make} ${v.model} ${v.variant || ""}`.toLowerCase().includes(q) ||
        v.stock_number.toLowerCase().includes(q) ||
        v.vin.toLowerCase().includes(q)
    );
  }, [vehicles, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by make, model, stock # or VIN..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="text-xs text-slate-500 font-semibold">
          Showing {filtered.length} of {vehicles.length} vehicles
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No vehicles match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            filtered.map((v) => (
              <div
                key={v.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {v.year} {v.make} {v.model} {v.variant || ""}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {v.condition || "used"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Stock #{v.stock_number} • {formatKm(v.odometer_km)} • {formatAud(v.total_price_cents)} Drive Away
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/passport/${v.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    <span>QR Passport</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => setActiveVehicle(v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Print Window Card</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <WindowCardModal
        vehicle={activeVehicle}
        isOpen={Boolean(activeVehicle)}
        onClose={() => setActiveVehicle(null)}
        branding={branding}
        dealershipName={dealershipName}
      />
    </div>
  );
}
