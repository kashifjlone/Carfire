"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, FileSpreadsheet } from "lucide-react";
import { InventoryTable } from "@/components/admin/InventoryTable";
import { AddVehicleModal } from "@/components/admin/AddVehicleModal";
import { FacebookFeedCard } from "@/components/admin/FacebookFeedCard";
import type { Vehicle } from "@/lib/types/inventory";
import type { StorefrontBranding } from "@/lib/branding/schema";

interface InventoryPageClientProps {
  initialVehicles: Vehicle[];
  dealershipId: string;
  branchId: string;
  dataSource: "supabase" | "demo";
  branding?: StorefrontBranding;
  dealershipName?: string;
  dealerPhone?: string;
  dealerAddress?: string;
}

export function InventoryPageClient({
  initialVehicles,
  dealershipId,
  branchId,
  dataSource,
  branding,
  dealershipName,
  dealerPhone,
  dealerAddress,
}: InventoryPageClientProps) {
  const router = useRouter();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const totalCount = initialVehicles.length;
  const publishedCount = initialVehicles.filter((v) => v.publication_status === "published").length;
  const draftCount = initialVehicles.filter((v) => v.publication_status === "draft").length;
  const underOfferOrSoldCount = initialVehicles.filter(
    (v) => v.availability === "under_offer" || v.availability === "sold"
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Header with Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black tracking-tight">Stock Inventory</h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${dataSource === "supabase"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                }`}
            >
              {dataSource === "supabase" ? "Live DB" : "Demo"}
            </span>
          </div>
          <p className="text-sm text-slate-500">
            Manage your vehicles, pricing, and live website publications.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/import"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-sm font-semibold transition shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Import CSV</span>
          </Link>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Vehicle</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Total Vehicles</div>
          <div className="text-2xl font-black mt-1">{totalCount}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Live on Storefront</div>
          <div className="text-2xl font-black mt-1 text-emerald-600">{publishedCount}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Drafts / In Recon</div>
          <div className="text-2xl font-black mt-1 text-amber-600">{draftCount}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Under Offer / Sold</div>
          <div className="text-2xl font-black mt-1 text-blue-600">{underOfferOrSoldCount}</div>
        </div>
      </div>

      {/* Facebook AIA Catalog Sync Card */}
      <FacebookFeedCard />

      {/* Inventory Table */}
      <InventoryTable
        key={initialVehicles.map((v) => v.id).join(",")}
        initialVehicles={initialVehicles}
        dealershipId={dealershipId}
        branchId={branchId}
        branding={branding}
        dealershipName={dealershipName}
        dealerPhone={dealerPhone}
        dealerAddress={dealerAddress}
      />

      {/* Add Vehicle Modal */}
      <AddVehicleModal
        dealershipId={dealershipId}
        branchId={branchId}
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onVehicleAdded={() => router.refresh()}
      />
    </div>
  );
}
