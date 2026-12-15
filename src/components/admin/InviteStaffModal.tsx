"use client";

import React, { useState } from "react";
import { X, UserPlus, Shield, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { inviteStaffMemberAction } from "@/lib/team/actions";
import { ROLE_PERMISSIONS, type StaffRole } from "@/lib/types/team";
import type { DealershipBranch } from "@/lib/branches/branch-store";

interface InviteStaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  dealershipId: string;
  branches: DealershipBranch[];
}

export function InviteStaffModal({
  isOpen,
  onClose,
  onSuccess,
  dealershipId,
  branches,
}: InviteStaffModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRole>("sales");
  const [allBranches, setAllBranches] = useState(true);
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>(() =>
    branches[0] ? [branches[0].id] : []
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleBranch = (branchId: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allBranches && selectedBranchIds.length === 0) {
      setError("Please select at least one branch for this staff member.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    const res = await inviteStaffMemberAction({
      dealershipId,
      name,
      email,
      phone,
      role,
      allBranches,
      branchIds: allBranches ? undefined : selectedBranchIds,
    });

    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || "Failed to invite staff member");
      return;
    }

    setSuccessMessage(res.message || "Invitation sent successfully!");
    setTimeout(() => {
      onSuccess();
      onClose();
      // Reset
      setName("");
      setEmail("");
      setPhone("");
      setRole("sales");
      setAllBranches(true);
      setSuccessMessage(null);
    }, 1200);
  };

  const selectedRoleDef = ROLE_PERMISSIONS[role];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl p-6 sm:p-8 shadow-2xl relative text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">Invite Staff Member</h2>
            <p className="text-xs text-slate-500">
              Add dealership consultants, sales reps, yard managers, or external accountants.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Liam O'Connor"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Australian Phone *
              </label>
              <input
                type="tel"
                required
                placeholder="0412 345 678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Work Email Address *
            </label>
            <input
              type="email"
              required
              placeholder="liam@peninsulamotors.com.au"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Role Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Dealership Role & Permissions *
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="sales">Sales Representative (Catalog & Leads only)</option>
              <option value="manager">Branch / Yard Manager (Stock & Dealings Book)</option>
              <option value="admin">General Manager / Admin (Full Operations)</option>
              <option value="viewer">Auditor / Accountant (Read-Only Compliance & Reports)</option>
              <option value="owner">Dealership Owner / Principal</option>
            </select>

            <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-500" />
                <span>{selectedRoleDef.title}</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400">{selectedRoleDef.description}</p>
            </div>
          </div>

          {/* Branch Access */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Branch Location Scoping *
            </label>
            <div className="space-y-2">
              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer text-xs">
                <input
                  type="radio"
                  name="branch_scope"
                  checked={allBranches}
                  onChange={() => setAllBranches(true)}
                  className="text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium">All Dealership Branches (Showrooms & Holding Yards)</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer text-xs">
                <input
                  type="radio"
                  name="branch_scope"
                  checked={!allBranches}
                  onChange={() => {
                    setAllBranches(false);
                    if (selectedBranchIds.length === 0 && branches[0]) {
                      setSelectedBranchIds([branches[0].id]);
                    }
                  }}
                  className="text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium">
                  Specific Branches / Yards Only ({branches.length} available)
                </span>
              </label>

              {!allBranches && (
                <div className="ml-4 pl-3 border-l-2 border-blue-500/30 space-y-1.5 pt-1">
                  {branches.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      No active branches found. Add branches in Branches &amp; Yards first.
                    </div>
                  ) : (
                    branches.map((branch) => {
                      const checked = selectedBranchIds.includes(branch.id);
                      return (
                        <label
                          key={branch.id}
                          className={`flex items-center justify-between gap-2 p-2 rounded-xl border cursor-pointer text-xs transition ${
                            checked
                              ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/30"
                              : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleBranch(branch.id)}
                              className="rounded text-blue-600 focus:ring-blue-500"
                            />
                            <span className="font-semibold">{branch.name}</span>
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {[branch.suburb, branch.state].filter(Boolean).join(", ")}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition shadow-sm flex items-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending Invitation...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Send Staff Invitation</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
