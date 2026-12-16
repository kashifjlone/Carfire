"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { formatAud, formatKm } from "@/lib/utils";
import type { Vehicle } from "@/lib/types/inventory";
import { deleteVehicleAction, setVehiclePublicationStatusAction } from "@/lib/inventory/actions";
import { runVehiclePpsrCheckAction } from "@/lib/ppsr/actions";
import { PpsrCertificateModal } from "@/components/admin/PpsrCertificateModal";
import { AddVehicleModal } from "@/components/admin/AddVehicleModal";
import { VehicleDetailModal } from "@/components/admin/VehicleDetailModal";
import type { PpsrCertificate } from "@/lib/types/ppsr";
import type { StorefrontBranding } from "@/lib/branding/schema";
import { calculateDaysInYard, classifyAgeingBucket, type StockAgeingItem } from "@/lib/reports/ageing";
import { Eye, EyeOff, ShieldCheck, ShieldAlert, Loader2, Pencil, Trash2, Maximize2 } from "lucide-react";

interface InventoryTableProps {
  initialVehicles: Vehicle[];
  dealershipId: string;
  branchId?: string;
  branding?: StorefrontBranding;
  dealershipName?: string;
  dealerPhone?: string;
  dealerAddress?: string;
  ageingMap?: Record<string, StockAgeingItem>;
  canViewFinancials?: boolean;
}

export function InventoryTable({
  initialVehicles,
  dealershipId,
  branchId,
  ageingMap = {},
  canViewFinancials = true,
}: InventoryTableProps) {
  const router = useRouter();
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialVehicles);
  const [activeCertificate, setActiveCertificate] = useState<PpsrCertificate | null>(null);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [viewingVehicleId, setViewingVehicleId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [checkingVin, setCheckingVin] = useState<string | null>(null);

  const viewingVehicle = viewingVehicleId
    ? vehicles.find((v) => v.id === viewingVehicleId) ?? null
    : null;

  const handleDelete = (v: Vehicle) => {
    setDeleteReason("");
    setDeleteTarget(v);
  };

  const confirmAuditedDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget || deleteReason.trim().length < 3) return;
    const target = deleteTarget;
    setDeletingId(target.id);
    const res = await deleteVehicleAction({
      dealershipId,
      vehicleId: target.id,
      reason: deleteReason.trim(),
    });
    setDeletingId(null);
    if (!res.success) {
      alert("Failed to delete vehicle: " + (res.error || "Unknown error"));
      return;
    }
    setVehicles((prev) => prev.filter((item) => item.id !== target.id));
    setDeleteTarget(null);
    setDeleteReason("");
    router.refresh();
  };

  const togglePublication = async (vehicleId: string, currentStatus: string) => {
    const nextStatus = currentStatus === "published" ? "draft" : "published";

    // Optimistic UI update
    setVehicles((prev) =>
      prev.map((v) => (v.id === vehicleId ? { ...v, publication_status: nextStatus } : v))
    );

    const res = await setVehiclePublicationStatusAction({
      dealershipId,
      vehicleId,
      status: nextStatus,
    });

    if (!res.success) {
      // Revert if failed
      setVehicles(initialVehicles);
      alert("Failed to update status: " + res.error);
    }
  };

  const handleRunPpsr = async (v: Vehicle) => {
    setCheckingVin(v.vin);
    const res = await runVehiclePpsrCheckAction({
      vehicleId: v.id,
      vin: v.vin,
      make: v.make,
      model: v.model,
      year: v.year,
      dealerName: "Southern Auto Group (NSW MD #089123)",
    });
    setCheckingVin(null);

    if (!res.success || !res.certificate) {
      alert(res.error || "Failed to execute PPSR search");
      return;
    }

    // Update vehicle ppsr status in local state
    setVehicles((prev) =>
      prev.map((item) => (item.id === v.id ? { ...item, ppsr_status: "clear" } : item))
    );

    setActiveCertificate(res.certificate);
    setIsCertModalOpen(true);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
      {/* Mobile Card List (< md) */}
      <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
        {vehicles.map((v) => {
          const isChecking = checkingVin === v.vin;
          const days = calculateDaysInYard(v.created_at);
          return (
            <div key={v.id} className="p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {v.year} {v.make} {v.model}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                        v.condition === "new"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {v.condition || "used"}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 capitalize truncate">
                    {v.variant || "Standard"} • {v.body_type} • {v.transmission}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-extrabold text-sm text-blue-600 dark:text-blue-400 tabular-nums">
                    {formatAud(v.total_price_cents)}
                  </div>
                  <div className="text-[10px] text-slate-400">{formatKm(v.odometer_km)}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-mono">
                  #{v.stock_number} • {v.vin}
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                      v.publication_status === "published"
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {v.publication_status}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {days}d
                  </span>
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => handleRunPpsr(v)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      v.ppsr_status === "clear"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                        : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    }`}
                  >
                    {v.ppsr_status === "clear" ? "PPSR Clear" : isChecking ? "..." : "Run PPSR"}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setViewingVehicleId(v.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                >
                  <Maximize2 className="w-3 h-3 text-blue-500" />
                  <span>View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingVehicle(v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                >
                  <Pencil className="w-3 h-3 text-slate-500" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => togglePublication(v.id, v.publication_status)}
                  title={v.publication_status === "published" ? "Unpublish" : "Publish Online"}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  {v.publication_status === "published" ? (
                    <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(v)}
                  disabled={deletingId === v.id}
                  title="Delete Vehicle"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 disabled:opacity-50"
                >
                  {deletingId === v.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Compact Table (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="py-2.5 px-2.5 whitespace-nowrap">Vehicle</th>
              <th className="py-2.5 px-2.5 whitespace-nowrap">Stock # / VIN</th>
              <th className="py-2.5 px-2 text-right whitespace-nowrap">Odometer</th>
              <th className="py-2.5 px-2 text-right whitespace-nowrap">Drive Away</th>
              {canViewFinancials && <th className="py-2.5 px-2 text-right whitespace-nowrap">Capital</th>}
              {canViewFinancials && <th className="py-2.5 px-2 text-right whitespace-nowrap">Holding</th>}
              <th className="py-2.5 px-2 text-center whitespace-nowrap">PPSR</th>
              <th className="py-2.5 px-2 whitespace-nowrap">Status</th>
              <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {vehicles.map((v) => {
              const isChecking = checkingVin === v.vin;

              return (
                <tr key={v.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                  {/* Vehicle Title & Badge */}
                  <td className="py-2.5 px-2.5 align-middle">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <span className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[165px]">
                        {v.year} {v.make} {v.model}
                      </span>
                      <span
                        className={`px-1 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                          v.condition === "new"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {v.condition || "used"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 capitalize truncate max-w-[200px]">
                      {v.variant || "Standard"} • {v.body_type} • {v.transmission}
                    </div>
                  </td>

                  {/* Stock Number & VIN */}
                  <td className="py-2.5 px-2.5 align-middle whitespace-nowrap">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{v.stock_number}</div>
                    <div className="text-[10px] font-mono text-slate-400">{v.vin}</div>
                  </td>

                  {/* Odometer */}
                  <td className="py-2.5 px-2 align-middle text-right font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                    {formatKm(v.odometer_km)}
                  </td>

                  {/* Drive Away Price (ACL Hero Price) */}
                  <td className="py-2.5 px-2 align-middle text-right whitespace-nowrap tabular-nums">
                    <div className="font-extrabold text-blue-600 dark:text-blue-400">
                      {formatAud(v.total_price_cents)}
                    </div>
                  </td>

                  {/* Capital Locked (Role-Gated) */}
                  {canViewFinancials && (
                    <td className="py-2.5 px-2 align-middle text-right font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums">
                      {ageingMap[v.id] ? formatAud(ageingMap[v.id].capitalLockedCents) : "—"}
                    </td>
                  )}

                  {/* Accrued Holding Cost (Role-Gated) */}
                  {canViewFinancials && (
                    <td className="py-2.5 px-2 align-middle text-right font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap tabular-nums">
                      {ageingMap[v.id]
                        ? formatAud(ageingMap[v.id].accruedHoldingCostCents)
                        : "—"}
                    </td>
                  )}

                  {/* PPSR Title Status & Trigger */}
                  <td className="py-2.5 px-2 align-middle text-center whitespace-nowrap">
                    {v.ppsr_status === "clear" ? (
                      <button
                        onClick={() => handleRunPpsr(v)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition"
                      >
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        <span>Clear</span>
                      </button>
                    ) : (
                      <button
                        disabled={isChecking}
                        onClick={() => handleRunPpsr(v)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-600 border border-slate-200 dark:border-slate-700 transition"
                      >
                        {isChecking ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                            <span>...</span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="w-3 h-3 text-amber-500" />
                            <span>Check</span>
                          </>
                        )}
                      </button>
                    )}
                  </td>

                  {/* Publication Status Badge */}
                  <td className="py-2.5 px-2 align-middle whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${v.publication_status === "published"
                          ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
                          : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900"
                          }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${v.publication_status === "published" ? "bg-emerald-500" : "bg-amber-500"}`} />
                        <span>{v.publication_status}</span>
                      </span>
                      {(() => {
                        const days = calculateDaysInYard(v.created_at);
                        const bucket = classifyAgeingBucket(days);
                        const pillColor =
                          bucket === "critical"
                            ? "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                            : bucket === "aged" || bucket === "watch"
                              ? "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                              : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
                        return (
                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${pillColor}`}>
                            {days}d
                          </span>
                        );
                      })()}
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="py-2.5 px-2.5 align-middle text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingVehicleId(v.id)}
                        title="View Full Vehicle Details"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold transition"
                      >
                        <Maximize2 className="w-3 h-3 text-blue-500" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingVehicle(v)}
                        title="Edit Vehicle & Photos"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 dark:hover:bg-slate-800 text-[11px] font-semibold transition"
                      >
                        <Pencil className="w-3 h-3 text-slate-500" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePublication(v.id, v.publication_status)}
                        title={v.publication_status === "published" ? "Unpublish" : "Publish Online"}
                        className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      >
                        {v.publication_status === "published" ? (
                          <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(v)}
                        disabled={deletingId === v.id}
                        title="Delete Vehicle"
                        className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition disabled:opacity-50"
                      >
                        {deletingId === v.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Vehicle Detail Modal */}
      <VehicleDetailModal
        vehicle={viewingVehicle}
        ageingItem={viewingVehicle ? ageingMap[viewingVehicle.id] : undefined}
        canViewFinancials={canViewFinancials}
        isDeleting={Boolean(viewingVehicle && deletingId === viewingVehicle.id)}
        onClose={() => setViewingVehicleId(null)}
        onEdit={(v) => setEditingVehicle(v)}
        onDelete={(v) => handleDelete(v)}
        onTogglePublication={togglePublication}
      />

      {/* PPSR Certificate Modal */}
      <PpsrCertificateModal
        certificate={activeCertificate}
        isOpen={isCertModalOpen}
        onClose={() => setIsCertModalOpen(false)}
      />

      {/* Edit Vehicle & Media Modal */}
      <AddVehicleModal
        dealershipId={dealershipId}
        branchId={editingVehicle?.branch_id || branchId || "22222222-2222-2222-2222-222222222222"}
        isOpen={Boolean(editingVehicle)}
        editingVehicle={editingVehicle}
        onClose={() => setEditingVehicle(null)}
        onVehicleAdded={() => router.refresh()}
      />

      {/* Audited Deletion Reason Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={confirmAuditedDelete}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-sm font-black text-rose-600">
              Audit Deletion — {deleteTarget.year} {deleteTarget.make} {deleteTarget.model} (
              {deleteTarget.stock_number})
            </h3>
            <p className="text-xs text-slate-500">
              All vehicle deletions are permanently logged in the dealership audit trail. Please enter a reason.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Deletion Reason (Required)</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={200}
                placeholder="e.g. Wholesale trade-out / Duplicate stock entry"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deletingId === deleteTarget.id || deleteReason.trim().length < 3}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold"
              >
                {deletingId === deleteTarget.id ? "Moving..." : "Move to Trash Box"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
