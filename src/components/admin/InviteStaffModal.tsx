"use client";

import React, { useState } from "react";
import {
  X,
  UserPlus,
  Shield,
  CheckCircle2,
  AlertCircle,
  Loader2,
  KeyRound,
  Copy,
  Check,
  Mail,
} from "lucide-react";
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

function generateStrongTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#";
  let out = "Cf";
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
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
  const [loginMode, setLoginMode] = useState<"password" | "email_invite">("password");
  const [tempPassword, setTempPassword] = useState(() => generateStrongTempPassword());

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    password?: string;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const toggleBranch = (branchId: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId]
    );
  };

  const resetAndClose = () => {
    const shouldRefresh = Boolean(createdCredentials);
    setName("");
    setEmail("");
    setPhone("");
    setRole("sales");
    setAllBranches(true);
    setLoginMode("password");
    setTempPassword(generateStrongTempPassword());
    setError(null);
    setCreatedCredentials(null);
    setCopied(false);
    if (shouldRefresh) onSuccess();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allBranches && selectedBranchIds.length === 0) {
      setError("Please select at least one branch for this staff member.");
      return;
    }
    if (loginMode === "password" && tempPassword.trim().length < 8) {
      setError("Initial password must be at least 8 characters.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const res = await inviteStaffMemberAction({
      dealershipId,
      name,
      email,
      phone,
      role,
      allBranches,
      branchIds: allBranches ? undefined : selectedBranchIds,
      temporaryPassword: loginMode === "password" ? tempPassword.trim() : "",
    });

    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || "Failed to add staff member");
      return;
    }

    setCreatedCredentials({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: loginMode === "password" ? tempPassword.trim() : undefined,
      message: res.message || "Team member added successfully!",
    });
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const loginUrl =
      typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
    const text = createdCredentials.password
      ? `Carfire DMS Login Details for ${createdCredentials.name}\nLogin URL: ${loginUrl}\nEmail: ${createdCredentials.email}\nPassword: ${createdCredentials.password}`
      : `Carfire DMS Invitation sent to ${createdCredentials.email}\nLogin URL: ${loginUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const selectedRoleDef = ROLE_PERMISSIONS[role];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl p-6 sm:p-8 shadow-2xl relative text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        <button
          onClick={resetAndClose}
          className="absolute top-6 right-6 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">Add / Invite Staff Member</h2>
            <p className="text-xs text-slate-500">
              Create instant login credentials or send an email invite with role &amp; branch access.
            </p>
          </div>
        </div>

        {createdCredentials ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs space-y-2">
              <div className="font-bold text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Staff Member Ready!</span>
              </div>
              <p>{createdCredentials.message}</p>
            </div>

            {createdCredentials.password && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="font-bold text-slate-700 dark:text-slate-200">
                  Share These Login Credentials with {createdCredentials.name}:
                </div>
                <div className="font-mono bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                  <div>
                    <span className="text-slate-400">Login URL:</span>{" "}
                    <span className="font-bold text-blue-600">/login</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Email:</span>{" "}
                    <span className="font-bold">{createdCredentials.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Password:</span>{" "}
                    <span className="font-bold text-emerald-600">
                      {createdCredentials.password}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCredentials()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied to Clipboard!" : "Copy Login Details"}</span>
                </button>
              </div>
            )}

            <div className="pt-3 flex justify-end border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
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
                  Work Email Address (Login ID) *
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

              {/* Login Access Setup */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Staff Login Setup *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLoginMode("password")}
                    className={`p-2.5 rounded-xl border text-left text-xs transition flex items-start gap-2 ${
                      loginMode === "password"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-blue-500/30"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <KeyRound className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-bold">Set Initial Password</div>
                      <div className="text-[10px] text-slate-500">
                        Instant active login at /login
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLoginMode("email_invite")}
                    className={`p-2.5 rounded-xl border text-left text-xs transition flex items-start gap-2 ${
                      loginMode === "email_invite"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-blue-500/30"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Mail className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-bold">Email Invite Link</div>
                      <div className="text-[10px] text-slate-500">
                        Staff sets own password via email
                      </div>
                    </div>
                  </button>
                </div>

                {loginMode === "password" && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      required
                      minLength={8}
                      value={tempPassword}
                      onChange={(e) => setTempPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="flex-1 px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => setTempPassword(generateStrongTempPassword())}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Generate
                    </button>
                  </div>
                )}
              </div>

              {/* Role Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Dealership Role &amp; Permissions *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as StaffRole)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="sales">Sales Representative (Catalog &amp; Leads only)</option>
                  <option value="manager">Branch / Yard Manager (Stock &amp; Dealings Book)</option>
                  <option value="admin">General Manager / Admin (Full Operations)</option>
                  <option value="viewer">Auditor / Accountant (Read-Only Compliance &amp; Reports)</option>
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
                    <span className="font-medium">
                      All Dealership Branches (Showrooms &amp; Holding Yards)
                    </span>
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
                  onClick={resetAndClose}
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
                      <span>Provisioning Account...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {loginMode === "password"
                          ? "Create Staff Account"
                          : "Send Email Invitation"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
