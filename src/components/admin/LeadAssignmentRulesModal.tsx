"use client";

import React, { useState } from "react";
import {
  X,
  Zap,
  Plus,
  Trash2,
  Loader2,
  Users,
  UserCheck,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import {
  createLeadAssignmentRuleAction,
  deleteLeadAssignmentRuleAction,
  toggleLeadAssignmentRuleAction,
} from "@/lib/crm/assignment-actions";
import type {
  LeadAssignmentMode,
  LeadAssignmentRule,
  LeadRuleSource,
} from "@/lib/crm/assignment-rules";
import type { StaffOption } from "@/components/admin/LeadsKanban";

interface LeadAssignmentRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  dealershipId: string;
  staffMembers: StaffOption[];
  rules: LeadAssignmentRule[];
  onRulesChange: (nextRules: LeadAssignmentRule[]) => void;
}

const SOURCE_LABELS: Record<LeadRuleSource, string> = {
  website_enquiry: "Website Enquiry",
  test_drive_booking: "Test Drive Booking",
  online_offer: "Online Offer",
  trade_in: "Trade-In Request",
  walk_in: "Walk-In",
  phone_call: "Phone Call",
};

/**
 * Responsive modal for configuring automatic CRM lead assignment rules
 * (specific team member routing or fair Round-Robin rotation).
 */
export function LeadAssignmentRulesModal({
  isOpen,
  onClose,
  dealershipId,
  staffMembers,
  rules,
  onRulesChange,
}: LeadAssignmentRulesModalProps) {
  const [name, setName] = useState("");
  const [priority, setPriority] = useState<number>(10);
  const [matchSource, setMatchSource] = useState<"" | LeadRuleSource>("");
  const [matchCondition, setMatchCondition] = useState<"" | "new" | "used">("");
  const [mode, setMode] = useState<LeadAssignmentMode>("round_robin");
  const [assigneeId, setAssigneeId] = useState<string>(staffMembers[0]?.id || "");
  const [roundRobinIds, setRoundRobinIds] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [busyRuleId, setBusyRuleId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleRoundRobinMember = (id: string) => {
    setRoundRobinIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const selectedStaff = staffMembers.find((s) => s.id === assigneeId);
    const res = await createLeadAssignmentRuleAction({
      dealershipId,
      name,
      priority: Number(priority) || 100,
      matchSource: matchSource || null,
      matchVehicleCondition: matchCondition || null,
      assignmentMode: mode,
      assigneeUserId: mode === "specific_user" ? assigneeId || null : null,
      assigneeName: mode === "specific_user" ? selectedStaff?.name || null : null,
      roundRobinUserIds: mode === "round_robin" ? roundRobinIds : [],
    });

    setSaving(false);
    if (!res.success || !res.rule) {
      setError(res.error || "Failed to save rule.");
      return;
    }

    const updated = [...rules, res.rule].sort((a, b) => a.priority - b.priority);
    onRulesChange(updated);
    setName("");
    setMatchSource("");
    setMatchCondition("");
    setRoundRobinIds([]);
  };

  const handleToggle = async (rule: LeadAssignmentRule) => {
    setBusyRuleId(rule.id);
    const nextActive = !rule.isActive;
    const res = await toggleLeadAssignmentRuleAction({
      dealershipId,
      ruleId: rule.id,
      isActive: nextActive,
    });
    setBusyRuleId(null);
    if (!res.success) {
      setError(res.error || "Failed to update rule.");
      return;
    }
    onRulesChange(
      rules.map((r) => (r.id === rule.id ? { ...r, isActive: nextActive } : r))
    );
  };

  const handleDelete = async (rule: LeadAssignmentRule) => {
    if (!confirm(`Delete auto-assignment rule "${rule.name}"?`)) return;
    setBusyRuleId(rule.id);
    const res = await deleteLeadAssignmentRuleAction({
      dealershipId,
      ruleId: rule.id,
    });
    setBusyRuleId(null);
    if (!res.success) {
      setError(res.error || "Failed to delete rule.");
      return;
    }
    onRulesChange(rules.filter((r) => r.id !== rule.id));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assignment-rules-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="assignment-rules-title"
                className="text-base sm:text-lg font-black leading-tight"
              >
                CRM Auto-Assignment Rules
              </h2>
              <p className="text-xs text-slate-500">
                Automatically assign new website enquiries, offers, and test drives to your sales team.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close assignment rules modal"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Existing Rules List */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Active &amp; Saved Rules ({rules.length}) — Lower Priority Number Runs First
            </div>

            {rules.length === 0 ? (
              <div className="p-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500 space-y-1">
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  No auto-assignment rules yet
                </div>
                <p>
                  Create your first rule below (for example: Round-Robin across all sales staff, or
                  route Online Offers directly to your Sales Manager).
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {rules.map((rule) => {
                  const isBusy = busyRuleId === rule.id;
                  const staffLabel =
                    rule.assignmentMode === "specific_user"
                      ? `Assign to ${
                          staffMembers.find((s) => s.id === rule.assigneeUserId)?.name ||
                          rule.assigneeName ||
                          "Selected Staff"
                        }`
                      : rule.roundRobinUserIds.length > 0
                      ? `Round-Robin (${rule.roundRobinUserIds.length} selected staff)`
                      : "Round-Robin (All active sales staff)";

                  return (
                    <div
                      key={rule.id}
                      className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        rule.isActive
                          ? "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                          : "bg-slate-50 dark:bg-slate-900 border-slate-200/60 dark:border-slate-800 opacity-65"
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                            P{rule.priority}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {rule.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              rule.isActive
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {rule.isActive ? "Active" : "Paused"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold">
                            Source: {rule.matchSource ? SOURCE_LABELS[rule.matchSource] : "Any"}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold capitalize">
                            Stock: {rule.matchVehicleCondition || "Any"}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                            {rule.assignmentMode === "round_robin" ? (
                              <RefreshCw className="w-3 h-3" />
                            ) : (
                              <UserCheck className="w-3 h-3" />
                            )}
                            <span>{staffLabel}</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggle(rule)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-[11px] transition disabled:opacity-50"
                        >
                          {rule.isActive ? "Pause" : "Activate"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(rule)}
                          aria-label={`Delete rule ${rule.name}`}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add New Rule Form */}
          <form
            onSubmit={handleCreateRule}
            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3.5"
          >
            <div className="font-black text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-blue-600" />
              <span>Create New Auto-Assignment Rule</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Rule Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Round-Robin All Website Leads"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Priority (1 = First)
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={priority}
                  onChange={(e) => setPriority(Math.max(1, Number(e.target.value) || 100))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  When Lead Source Is
                </label>
                <select
                  value={matchSource}
                  onChange={(e) => setMatchSource(e.target.value as "" | LeadRuleSource)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">Any Source (Catch-All)</option>
                  <option value="website_enquiry">Website Enquiry</option>
                  <option value="test_drive_booking">Test Drive Booking</option>
                  <option value="online_offer">Online Offer</option>
                  <option value="trade_in">Trade-In Request</option>
                  <option value="walk_in">Walk-In</option>
                  <option value="phone_call">Phone Call</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Vehicle Condition
                </label>
                <select
                  value={matchCondition}
                  onChange={(e) => setMatchCondition(e.target.value as "" | "new" | "used")}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">Any Vehicle (New or Used)</option>
                  <option value="new">New Cars Only</option>
                  <option value="used">Used Cars Only</option>
                </select>
              </div>
            </div>

            {/* Assignment Mode */}
            <div className="space-y-2.5">
              <label className="block font-semibold text-slate-700 dark:text-slate-300">
                Assignment Strategy
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode("round_robin")}
                  className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    mode === "round_robin"
                      ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/30"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  }`}
                >
                  <Users className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      Round-Robin Rotation
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Distributes incoming leads evenly across your team one by one.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("specific_user")}
                  className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    mode === "specific_user"
                      ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/30"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  }`}
                >
                  <UserCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      Specific Team Member
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Routes all matching leads directly to one chosen staff member.
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {mode === "specific_user" ? (
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Select Team Member *
                </label>
                <select
                  required
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                >
                  {staffMembers.length === 0 && <option value="">No team members found</option>}
                  {staffMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                  Round-Robin Pool (Optional — leave unselected to rotate across ALL active staff)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {staffMembers.map((m) => {
                    const checked = roundRobinIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleRoundRobinMember(m.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                          checked
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {m.name} ({m.role})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-sm disabled:opacity-50 transition"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5" />
                )}
                <span>Save Auto-Assign Rule</span>
              </button>
            </div>
          </form>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
