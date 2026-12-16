"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  MapPin,
  Phone,
  ShieldCheck,
  Lock,
  CheckCircle2,
  X,
  Pencil,
  Trash2,
  RotateCcw,
  Loader2,
} from "lucide-react";
import {
  createBranchAction,
  deleteBranchAction,
  restoreBranchAction,
  permanentlyDeleteBranchAction,
  updateBranchAction,
} from "@/lib/branches/actions";
import type { DealershipBranch } from "@/lib/branches/branch-store";

export function BranchesManagementView({
  initialBranches,
  dealershipId,
  planName,
  multiBranchEnabled,
  maxBranches,
}: {
  initialBranches: DealershipBranch[];
  dealershipId: string;
  planName: string;
  multiBranchEnabled: boolean;
  maxBranches: number;
}) {
  const [branches, setBranches] = useState<DealershipBranch[]>(initialBranches);
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showTrashBox, setShowTrashBox] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DealershipBranch | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [trashActionId, setTrashActionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [form, setForm] = useState({
    name: "",
    address: "",
    suburb: "",
    state: "NSW" as DealershipBranch["state"],
    postcode: "",
    phone: "",
    licenceNumber: "",
  });

  const activeBranches = branches.filter((b) => b.isActive);
  const trashedBranches = branches.filter((b) => !b.isActive);
  const activeCount = activeBranches.length;
  const canAddMore = multiBranchEnabled && activeCount < maxBranches;

  const openCreate = () => {
    setNotice(null);
    setEditingId(null);
    setForm({
      name: "",
      address: "",
      suburb: "",
      state: "NSW",
      postcode: "",
      phone: "",
      licenceNumber: "",
    });
    setModalMode("create");
  };

  const openEdit = (b: DealershipBranch) => {
    setNotice(null);
    setEditingId(b.id);
    setForm({
      name: b.name,
      address: b.address,
      suburb: b.suburb,
      state: b.state,
      postcode: b.postcode,
      phone: b.phone,
      licenceNumber: b.licenceNumber,
    });
    setModalMode("edit");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);

    if (modalMode === "create") {
      const res = await createBranchAction({ dealershipId, ...form });
      setBusy(false);
      if (!res.success || !res.branch) {
        setNotice({ type: "err", text: res.error || "Failed to add branch." });
        return;
      }
      setBranches((prev) => [...prev, res.branch!]);
      setModalMode(null);
      setNotice({ type: "ok", text: `Branch "${res.branch.name}" added.` });
    } else if (modalMode === "edit" && editingId) {
      const res = await updateBranchAction(editingId, { dealershipId, ...form });
      setBusy(false);
      if (!res.success) {
        setNotice({ type: "err", text: res.error || "Failed to update branch." });
        return;
      }
      setBranches((prev) =>
        prev.map((b) => (b.id === editingId ? { ...b, ...form } : b))
      );
      setModalMode(null);
      setNotice({ type: "ok", text: "Branch details updated." });
    }
  };

  const handleMoveToTrash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setNotice(null);
    setTrashActionId(deleteTarget.id);
    const reason = deleteReason.trim() || "Moved to Trash Box";
    const res = await deleteBranchAction({
      branchId: deleteTarget.id,
      reason,
    });
    setTrashActionId(null);

    if (!res.success) {
      setNotice({ type: "err", text: res.error || "Failed to delete branch." });
      setDeleteTarget(null);
      return;
    }

    setBranches((prev) =>
      prev.map((item) =>
        item.id === deleteTarget.id
          ? { ...item, isActive: false, deletedAt: new Date().toISOString(), deletedReason: reason }
          : item
      )
    );
    setNotice({ type: "ok", text: `Branch "${deleteTarget.name}" moved to Trash Box.` });
    setDeleteTarget(null);
    setDeleteReason("");
  };

  const handleRestoreBranch = async (b: DealershipBranch) => {
    setNotice(null);
    setTrashActionId(b.id);
    const res = await restoreBranchAction({ branchId: b.id });
    setTrashActionId(null);
    if (!res.success) {
      setNotice({ type: "err", text: res.error || "Failed to restore branch." });
      return;
    }
    setBranches((prev) =>
      prev.map((item) =>
        item.id === b.id
          ? { ...item, isActive: true, deletedAt: null, deletedReason: null }
          : item
      )
    );
    setNotice({ type: "ok", text: `Branch "${b.name}" restored.` });
  };

  const handlePermanentDeleteBranch = async (b: DealershipBranch) => {
    if (!confirm(`Permanently delete "${b.name}"? This cannot be undone.`)) return;
    setNotice(null);
    setTrashActionId(b.id);
    const res = await permanentlyDeleteBranchAction({ branchId: b.id });
    setTrashActionId(null);
    if (!res.success) {
      setNotice({ type: "err", text: res.error || "Failed to permanently delete branch." });
      return;
    }
    setBranches((prev) => prev.filter((item) => item.id !== b.id));
    setNotice({ type: "ok", text: `Branch "${b.name}" permanently deleted.` });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">
            Dealership Branches &amp; Yards
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage multi-location showrooms, state motor dealer licences, and yard-specific addresses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowTrashBox((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold transition shadow-sm ${
              showTrashBox
                ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            }`}
          >
            <Trash2 className="w-4 h-4 text-rose-500" />
            <span>Trash Box ({trashedBranches.length})</span>
          </button>

          {canAddMore ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Branch / Yard</span>
            </button>
          ) : (
            <Link
              href="/admin/billing"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition shadow-sm"
            >
              <Lock className="w-4 h-4" />
              <span>Upgrade Plan for More Branches</span>
            </Link>
          )}
        </div>
      </div>

      {/* Subscription Quota Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-slate-100">
              {planName} Branch Quota: {activeCount} / {maxBranches} Active Branch
              {maxBranches === 1 ? "" : "es"}
            </div>
            <div className="text-slate-500">
              {multiBranchEnabled
                ? "Multi-branch routing & header yard switcher enabled."
                : "Multi-branch yards are gated to Growth / Scale plans (or Super Admin override)."}
            </div>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-full font-bold ${
            multiBranchEnabled
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          {multiBranchEnabled ? "Multi-Branch ON" : "Single-Branch Plan"}
        </span>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold ${
            notice.type === "err"
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-emerald-50 border-emerald-200 text-emerald-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {showTrashBox ? (
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-3xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span>Branches Trash Box ({trashedBranches.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Deleted branches are kept here safely. Restore them back or delete permanently.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTrashBox(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Back to Active Branches
            </button>
          </div>

          {trashedBranches.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Branches Trash Box is empty.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trashedBranches.map((b) => (
                <div
                  key={b.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="font-black text-sm">{b.name}</div>
                    <div className="text-xs text-slate-500">
                      {[b.address, b.suburb, b.state, b.postcode].filter(Boolean).join(", ")} • {b.phone}
                    </div>
                    <div className="text-xs text-rose-600 dark:text-rose-400">
                      Reason: <strong>{b.deletedReason || "Moved to Trash Box"}</strong>
                      {b.deletedAt ? ` • Deleted ${new Date(b.deletedAt).toLocaleDateString("en-AU")}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={trashActionId === b.id}
                      onClick={() => handleRestoreBranch(b)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      {trashActionId === b.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>Restore</span>
                    </button>

                    <button
                      type="button"
                      disabled={trashActionId === b.id}
                      onClick={() => handlePermanentDeleteBranch(b)}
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
        /* Active Branches Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {activeBranches.map((b) => (
          <div
            key={b.id}
            className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 shadow-sm space-y-4 ${
              b.isActive
                ? "border-slate-200 dark:border-slate-800"
                : "border-slate-200 dark:border-slate-800 opacity-60"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-black text-base">{b.name}</h3>
                  {b.isActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">
                      Inactive
                    </span>
                  )}
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-mono text-blue-600 dark:text-blue-400 mt-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {b.state} • {b.licenceNumber || "Licence Pending"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  title="Edit Branch"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteReason("");
                    setDeleteTarget(b);
                  }}
                  title="Move Branch to Trash Box"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {b.address}, {b.suburb} {b.state} {b.postcode}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{b.phone}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}

      {/* Create / Edit Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-black">
              {modalMode === "create" ? "Add New Branch / Yard" : "Edit Branch Details"}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Branch / Yard Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Parramatta Commercial Utes"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Street Address</label>
                <input
                  type="text"
                  required
                  placeholder="184 Parramatta Rd"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Suburb</label>
                <input
                  type="text"
                  required
                  placeholder="Granville"
                  value={form.suburb}
                  onChange={(e) => setForm((f) => ({ ...f, suburb: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">State</label>
                  <select
                    value={form.state}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        state: e.target.value as DealershipBranch["state"],
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="NSW">NSW</option>
                    <option value="VIC">VIC</option>
                    <option value="QLD">QLD</option>
                    <option value="SA">SA</option>
                    <option value="WA">WA</option>
                    <option value="TAS">TAS</option>
                    <option value="ACT">ACT</option>
                    <option value="NT">NT</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Postcode</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    placeholder="2142"
                    value={form.postcode}
                    onChange={(e) => setForm((f) => ({ ...f, postcode: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Branch Phone</label>
                <input
                  type="text"
                  required
                  placeholder="(02) 9876 5432"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Motor Dealer Licence #</label>
                <input
                  type="text"
                  required
                  placeholder="MD #089123"
                  value={form.licenceNumber}
                  onChange={(e) => setForm((f) => ({ ...f, licenceNumber: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                {busy ? "Saving..." : modalMode === "create" ? "Create Branch" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move Branch to Trash Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleMoveToTrash}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-black text-base text-rose-600">
              Move Branch to Trash Box
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Move <strong>{deleteTarget.name}</strong> to the Trash Box? You can restore it anytime from Trash Box.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Reason for Removal *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={200}
                placeholder="e.g. Yard closed / Consolidated location"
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
                disabled={trashActionId === deleteTarget.id || deleteReason.trim().length < 3}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold"
              >
                {trashActionId === deleteTarget.id ? "Moving..." : "Move to Trash Box"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
