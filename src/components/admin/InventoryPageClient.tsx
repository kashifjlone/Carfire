"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  FileSpreadsheet,
  DollarSign,
  TrendingDown,
  Trash2,
  RotateCcw,
  Loader2,
  Search,
  X,
  Building2,
  MapPin,
  ChevronDown,
  Check,
} from "lucide-react";
import { InventoryTable } from "@/components/admin/InventoryTable";
import { AddVehicleModal } from "@/components/admin/AddVehicleModal";
import {
  restoreVehicleAction,
  permanentlyDeleteVehicleAction,
} from "@/lib/inventory/actions";
import {
  deleteLeadAction,
  updateLeadStageAction,
} from "@/lib/crm/actions";
import type { Vehicle } from "@/lib/types/inventory";
import type { LeadItem, StaffOption } from "@/components/admin/LeadsKanban";
import type { StorefrontBranding } from "@/lib/branding/schema";
import {
  buildStockAgeingReport,
  type AgeingBucket,
  type StockAgeingItem,
} from "@/lib/reports/ageing";
import { groupLeadsByVehicle } from "@/lib/inventory/vehicle-leads";
import { formatAud } from "@/lib/utils";

export interface InventoryBranchTabOption {
  id: string;
  name: string;
  suburb?: string;
  state?: string;
}

interface InventoryPageClientProps {
  initialVehicles: Vehicle[];
  initialLeads?: LeadItem[];
  staffMembers?: StaffOption[];
  dealershipId: string;
  branchId: string;
  branches?: InventoryBranchTabOption[];
  canViewAllBranches?: boolean;
  initialBranchTab?: string;
  dataSource: "supabase" | "demo";
  branding?: StorefrontBranding;
  dealershipName?: string;
  dealerPhone?: string;
  dealerAddress?: string;
  privateCostMap?: Record<string, number>;
  canViewFinancials?: boolean;
  metaSocialEnabled?: boolean;
}

export function InventoryPageClient({
  initialVehicles,
  initialLeads = [],
  staffMembers = [],
  dealershipId,
  branchId,
  branches = [],
  canViewAllBranches = true,
  initialBranchTab = "all",
  dataSource,
  branding,
  dealershipName,
  dealerPhone,
  dealerAddress,
  privateCostMap = {},
  canViewFinancials = true,
  metaSocialEnabled = true,
}: InventoryPageClientProps) {
  const router = useRouter();
  const [leads, setLeads] = useState<LeadItem[]>(initialLeads);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showTrashBox, setShowTrashBox] = useState(false);
  const [trashActionId, setTrashActionId] = useState<string | null>(null);
  const [selectedBranchTab, setSelectedBranchTab] = useState<string>(initialBranchTab);
  const [moreBranchesOpen, setMoreBranchesOpen] = useState(false);
  const moreBranchesRef = useRef<HTMLDivElement | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<AgeingBucket | "all">("all");
  const [selectedCondition, setSelectedCondition] = useState<"all" | "new" | "used" | "sold">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "price_asc" | "price_desc" | "km_asc" | "year_desc">("newest");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    setLeads(initialLeads);
  }, [initialLeads]);

  useEffect(() => {
    if (!moreBranchesOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreBranchesRef.current && !moreBranchesRef.current.contains(e.target as Node)) {
        setMoreBranchesOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [moreBranchesOpen]);

  const MAX_INLINE_BRANCHES = 5;
  const { visibleBranches, overflowBranches } = useMemo(() => {
    if (branches.length <= MAX_INLINE_BRANCHES) {
      return { visibleBranches: branches, overflowBranches: [] as InventoryBranchTabOption[] };
    }
    const inline = branches.slice(0, MAX_INLINE_BRANCHES);
    const overflow = branches.slice(MAX_INLINE_BRANCHES);
    // Keep the active branch visible in the primary row if it was picked from overflow
    const activeInOverflowIdx = overflow.findIndex((b) => b.id === selectedBranchTab);
    if (activeInOverflowIdx >= 0) {
      const activeBranch = overflow[activeInOverflowIdx];
      const swappedOut = inline[inline.length - 1];
      return {
        visibleBranches: [...inline.slice(0, -1), activeBranch],
        overflowBranches: [
          swappedOut,
          ...overflow.filter((_, idx) => idx !== activeInOverflowIdx),
        ],
      };
    }
    return { visibleBranches: inline, overflowBranches: overflow };
  }, [branches, selectedBranchTab]);

  const allActiveVehicles = useMemo(
    () =>
      initialVehicles.filter(
        (v) => !v.deleted_at && v.availability !== "sold" && v.publication_status !== "archived"
      ),
    [initialVehicles]
  );

  const allSoldVehicles = useMemo(
    () => initialVehicles.filter((v) => !v.deleted_at && v.availability === "sold"),
    [initialVehicles]
  );

  const branchStats = useMemo(() => {
    const map = new Map<string, { count: number; totalCents: number }>();
    for (const v of allActiveVehicles) {
      const key = v.branch_id || "";
      const prev = map.get(key) || { count: 0, totalCents: 0 };
      prev.count += 1;
      prev.totalCents += v.total_price_cents || 0;
      map.set(key, prev);
    }
    return map;
  }, [allActiveVehicles]);

  const activeVehicles = useMemo(() => {
    if (!selectedBranchTab || selectedBranchTab === "all") {
      return allActiveVehicles;
    }
    return allActiveVehicles.filter((v) => v.branch_id === selectedBranchTab);
  }, [allActiveVehicles, selectedBranchTab]);

  const soldVehicles = useMemo(() => {
    if (!selectedBranchTab || selectedBranchTab === "all") {
      return allSoldVehicles;
    }
    return allSoldVehicles.filter((v) => v.branch_id === selectedBranchTab);
  }, [allSoldVehicles, selectedBranchTab]);

  const effectiveAddBranchId =
    selectedBranchTab && selectedBranchTab !== "all" ? selectedBranchTab : branchId;

  // Trash Box holds ONLY deleted/archived-unsold vehicles — never sold vehicles
  const trashedVehicles = useMemo(
    () =>
      initialVehicles.filter(
        (v) =>
          Boolean(v.deleted_at) ||
          (v.publication_status === "archived" && v.availability !== "sold")
      ),
    [initialVehicles]
  );

  const ageingReport = useMemo(
    () => buildStockAgeingReport(activeVehicles, privateCostMap),
    [activeVehicles, privateCostMap]
  );

  const totalDriveAwayCents = useMemo(
    () => activeVehicles.reduce((sum, v) => sum + (v.total_price_cents || 0), 0),
    [activeVehicles]
  );

  const ageingMap = useMemo(() => {
    const map: Record<string, StockAgeingItem> = {};
    for (const item of ageingReport.items) {
      map[item.vehicle.id] = item;
    }
    return map;
  }, [ageingReport.items]);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const basePool = selectedCondition === "sold" ? soldVehicles : activeVehicles;
    const list = basePool.filter((v) => {
      if (
        selectedCondition !== "all" &&
        selectedCondition !== "sold" &&
        (v.condition || "used") !== selectedCondition
      ) {
        return false;
      }
      if (selectedCondition !== "sold" && selectedBucket !== "all" && ageingMap[v.id]?.bucket !== selectedBucket) {
        return false;
      }
      if (q) {
        const haystack = `${v.year} ${v.make} ${v.model} ${v.variant || ""} ${v.stock_number} ${v.vin} ${v.body_type}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case "price_asc":
          return a.total_price_cents - b.total_price_cents;
        case "price_desc":
          return b.total_price_cents - a.total_price_cents;
        case "km_asc":
          return a.odometer_km - b.odometer_km;
        case "year_desc":
          return b.year - a.year;
        case "newest":
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });
  }, [activeVehicles, soldVehicles, selectedBucket, selectedCondition, sortBy, searchQuery, ageingMap]);

  const leadsByVehicle = useMemo(
    () => groupLeadsByVehicle(filteredVehicles, leads),
    [filteredVehicles, leads]
  );

  const handleLeadStageChange = async (leadId: string, nextStage: LeadItem["stage"]) => {
    const previousLeads = leads;
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, stage: nextStage } : l))
    );
    const res = await updateLeadStageAction({
      dealershipId,
      leadId,
      stage: nextStage,
    });
    if (!res.success) {
      setLeads(previousLeads);
      alert(res.error || "Failed to update lead stage.");
      return;
    }
    if (res.reassignedUserId) {
      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId ? { ...l, assignedUserId: res.reassignedUserId } : l
        )
      );
    }
    router.refresh();
  };

  const handleLeadAssigneeChange = (leadId: string, userId: string | undefined) => {
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, assignedUserId: userId } : l))
    );
  };

  const handleLeadDelete = async (lead: LeadItem) => {
    if (!confirm(`Delete lead from ${lead.name}? This cannot be undone.`)) return;
    const previousLeads = leads;
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    const res = await deleteLeadAction({ dealershipId, leadId: lead.id });
    if (!res.success) {
      setLeads(previousLeads);
      alert(res.error || "Failed to delete lead.");
      return;
    }
    router.refresh();
  };

  const handleRestoreFromTrash = async (vehicleId: string) => {
    setTrashActionId(vehicleId);
    const res = await restoreVehicleAction({ dealershipId, vehicleId });
    setTrashActionId(null);
    if (res.success) {
      router.refresh();
    } else {
      alert(res.error || "Failed to restore vehicle.");
    }
  };

  const handlePermanentDelete = async (v: Vehicle) => {
    if (!confirm(`Permanently delete ${v.year} ${v.make} ${v.model} (${v.stock_number})? This cannot be undone.`)) {
      return;
    }
    setTrashActionId(v.id);
    const res = await permanentlyDeleteVehicleAction({ dealershipId, vehicleId: v.id });
    setTrashActionId(null);
    if (res.success) {
      router.refresh();
    } else {
      alert(res.error || "Failed to permanently delete vehicle.");
    }
  };

  const totalCount = activeVehicles.length;
  const publishedCount = activeVehicles.filter((v) => v.publication_status === "published").length;
  const draftCount = activeVehicles.filter((v) => v.publication_status === "draft").length;
  const underOfferCount = activeVehicles.filter((v) => v.availability === "under_offer").length;
  const soldCount = soldVehicles.length;
  const underOfferOrSoldCount = underOfferCount + soldCount;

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

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowTrashBox((prev) => !prev)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition shadow-sm ${
              showTrashBox
                ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            }`}
          >
            <Trash2 className="w-4 h-4 text-rose-500" />
            <span>Trash Box ({trashedVehicles.length})</span>
          </button>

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

      {/* Sleek Scrollbar-Free Branch / Yard Switcher */}
      {!showTrashBox && branches.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl px-3 py-2.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Filter inventory by branch or yard"
              className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0"
            >
              {canViewAllBranches && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedBranchTab === "all"}
                  onClick={() => setSelectedBranchTab("all")}
                  className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                    selectedBranchTab === "all"
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-blue-300 hover:bg-blue-50/60 dark:hover:bg-slate-800"
                  }`}
                >
                  <Building2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      selectedBranchTab === "all"
                        ? "text-blue-100"
                        : "text-slate-400 group-hover:text-blue-500"
                    }`}
                  />
                  <span>All Branches</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-extrabold leading-none ${
                      selectedBranchTab === "all"
                        ? "bg-white/20 text-white"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700"
                    }`}
                  >
                    {allActiveVehicles.length}
                  </span>
                </button>
              )}

              {visibleBranches.map((branch) => {
                const isActive = selectedBranchTab === branch.id;
                const stat = branchStats.get(branch.id) || { count: 0, totalCents: 0 };
                return (
                  <button
                    key={branch.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    title={branch.state ? `${branch.name} (${branch.state})` : branch.name}
                    onClick={() => setSelectedBranchTab(branch.id)}
                    className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                      isActive
                        ? "bg-blue-600 text-white font-bold shadow-xs"
                        : "bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-blue-300 hover:bg-blue-50/60 dark:hover:bg-slate-800"
                    }`}
                  >
                    <MapPin
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive
                          ? "text-blue-100"
                          : "text-slate-400 group-hover:text-blue-500"
                      }`}
                    />
                    <span className="max-w-[140px] truncate">{branch.name}</span>
                    {branch.state && (
                      <span
                        className={`text-[9.5px] font-bold uppercase ${
                          isActive ? "text-blue-100/90" : "text-slate-400"
                        }`}
                      >
                        {branch.state}
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-extrabold leading-none ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700"
                      }`}
                    >
                      {stat.count}
                    </span>
                  </button>
                );
              })}

              {overflowBranches.length > 0 && (
                <div className="relative" ref={moreBranchesRef}>
                  <button
                    type="button"
                    onClick={() => setMoreBranchesOpen((prev) => !prev)}
                    aria-expanded={moreBranchesOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-300 text-xs font-bold text-slate-600 dark:text-slate-300 transition"
                  >
                    <span>+{overflowBranches.length} more</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                        moreBranchesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {moreBranchesOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 z-40 space-y-0.5"
                    >
                      {overflowBranches.map((branch) => {
                        const isActive = selectedBranchTab === branch.id;
                        const stat = branchStats.get(branch.id) || { count: 0, totalCents: 0 };
                        return (
                          <button
                            key={branch.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setSelectedBranchTab(branch.id);
                              setMoreBranchesOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition ${
                              isActive
                                ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold"
                                : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{branch.name}</span>
                              {branch.state && (
                                <span className="text-[10px] uppercase text-slate-400 shrink-0">
                                  {branch.state}
                                </span>
                              )}
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                                {stat.count}
                              </span>
                              {isActive && <Check className="w-3.5 h-3.5 text-blue-600" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              href="/admin/branches"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-slate-500 hover:text-blue-600 hover:bg-blue-50/70 dark:hover:bg-slate-800 whitespace-nowrap transition shrink-0 ml-auto"
            >
              <span>Manage Yards →</span>
            </Link>
          </div>
        </div>
      )}

      {!showTrashBox && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
            <div className="text-xs text-slate-500 font-medium">Stock Overview</div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black">{totalCount}</span>
              <span className="text-xs font-medium text-slate-400">total</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                {publishedCount} Live
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                {draftCount} Draft
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setSelectedCondition((prev) => (prev === "sold" ? "all" : "sold"))
            }
            className={`text-left bg-white dark:bg-slate-900 border p-4 rounded-2xl shadow-sm flex flex-col justify-between transition ${
              selectedCondition === "sold"
                ? "border-emerald-500 ring-2 ring-emerald-500/20"
                : "border-slate-200 dark:border-slate-800 hover:border-blue-300"
            }`}
          >
            <div className="text-xs text-slate-500 font-medium">Under Offer / Sold</div>
            <div className="text-2xl font-black mt-1 text-blue-600">{underOfferOrSoldCount}</div>
            <div className="text-[11px] text-slate-400 mt-2">
              {underOfferCount} Under Offer • {soldCount} Sold
            </div>
          </button>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Total Drive-Away Value</span>
              <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <div className="text-2xl font-black mt-1 text-emerald-600">
              {formatAud(totalDriveAwayCents)}
            </div>
            <div className="text-[11px] text-slate-400 mt-2">ACL s 48 total stock value</div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Capital Locked</span>
              <DollarSign className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <div className="text-2xl font-black mt-1">
              {canViewFinancials
                ? formatAud(ageingReport.summary.totalCapitalLockedCents)
                : "Restricted"}
            </div>
            <div className="text-[11px] text-slate-400 mt-2">Active stock cost</div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Accrued Holding Cost</span>
              <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
            </div>
            <div className="text-2xl font-black mt-1 text-rose-600">
              {canViewFinancials
                ? formatAud(ageingReport.summary.totalAccruedHoldingCostCents)
                : "Restricted"}
            </div>
            <div className="text-[11px] text-slate-400 mt-2">Cumulative floorplan</div>
          </div>
        </div>
      )}

      {showTrashBox ? (
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span>Inventory Trash Box ({trashedVehicles.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Deleted vehicles are stored here safely. Restore them back to Draft or delete permanently.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTrashBox(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Back to Active Stock
            </button>
          </div>

          {trashedVehicles.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Trash Box is empty.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trashedVehicles.map((v) => (
                <div
                  key={v.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {v.year} {v.make} {v.model} {v.variant || ""}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      Stock #{v.stock_number} • VIN: {v.vin} • {formatAud(v.total_price_cents)}
                    </div>
                    <div className="text-xs text-rose-600 dark:text-rose-400">
                      Reason: <strong>{v.deleted_reason || "Moved to Trash Box"}</strong>
                      {v.deleted_at ? ` • Deleted ${new Date(v.deleted_at).toLocaleDateString("en-AU")}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={trashActionId === v.id}
                      onClick={() => handleRestoreFromTrash(v.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      {trashActionId === v.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>Restore</span>
                    </button>

                    <button
                      type="button"
                      disabled={trashActionId === v.id}
                      onClick={() => handlePermanentDelete(v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Permanently</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Search + Condition Filter Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-500 mr-1">Condition:</span>
              {(
                [
                  { id: "all", label: `All Active (${activeVehicles.length})` },
                  {
                    id: "new",
                    label: `New (${activeVehicles.filter((v) => v.condition === "new").length})`,
                  },
                  {
                    id: "used",
                    label: `Used (${activeVehicles.filter((v) => (v.condition || "used") === "used").length})`,
                  },
                  {
                    id: "sold",
                    label: `Sold (${soldCount})`,
                  },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCondition(c.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition ${
                    selectedCondition === c.id
                      ? c.id === "sold"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-blue-600 text-white border-blue-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="flex items-center gap-2">
                <label htmlFor="yard-age-filter" className="font-bold text-slate-500 whitespace-nowrap">
                  Yard Age:
                </label>
                <select
                  id="yard-age-filter"
                  value={selectedBucket}
                  onChange={(e) => setSelectedBucket(e.target.value as AgeingBucket | "all")}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All ({activeVehicles.length})</option>
                  <option value="fresh">
                    0–30d Fresh ({ageingReport.items.filter((i) => i.bucket === "fresh").length})
                  </option>
                  <option value="watch">
                    31–45d Watch ({ageingReport.items.filter((i) => i.bucket === "watch").length})
                  </option>
                  <option value="aged">
                    46–60d Aged ({ageingReport.items.filter((i) => i.bucket === "aged").length})
                  </option>
                  <option value="critical">
                    61+d Critical ({ageingReport.items.filter((i) => i.bucket === "critical").length})
                  </option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="inventory-sort" className="font-bold text-slate-500 whitespace-nowrap">
                  Sort:
                </label>
                <select
                  id="inventory-sort"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | "newest"
                        | "oldest"
                        | "price_asc"
                        | "price_desc"
                        | "km_asc"
                        | "year_desc"
                    )
                  }
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="newest">Newest Added</option>
                  <option value="oldest">Oldest in Yard</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="km_asc">Lowest Kilometres</option>
                  <option value="year_desc">Year: Newest First</option>
                </select>
              </div>

              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Search inventory"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search make, model, stock #, VIN..."
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

      {/* Inventory Table */}
      <InventoryTable
        initialVehicles={filteredVehicles}
        dealershipId={dealershipId}
        branchId={effectiveAddBranchId}
        branches={branches}
        branding={branding}
        dealershipName={dealershipName}
        dealerPhone={dealerPhone}
        dealerAddress={dealerAddress}
        ageingMap={ageingMap}
        canViewFinancials={canViewFinancials}
        metaSocialEnabled={metaSocialEnabled}
        leadsByVehicle={leadsByVehicle}
        staffMembers={staffMembers}
        onLeadStageChange={handleLeadStageChange}
        onLeadAssigneeChange={handleLeadAssigneeChange}
        onLeadDelete={handleLeadDelete}
      />
        </>
      )}

      {/* Add Vehicle Modal */}
      <AddVehicleModal
        dealershipId={dealershipId}
        branchId={effectiveAddBranchId}
        branches={branches}
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onVehicleAdded={() => router.refresh()}
      />
    </div>
  );
}
