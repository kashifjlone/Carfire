"use client";

import React, { useState } from "react";
import Link from "next/link";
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
  Scale,
  Layers,
  GitBranch,
  ExternalLink,
} from "lucide-react";
import {
  createCrmTeamAction,
  createLeadAssignmentRuleAction,
  deleteCrmTeamAction,
  deleteLeadAssignmentRuleAction,
  toggleLeadAssignmentRuleAction,
  updateCrmTeamMembersAction,
} from "@/lib/crm/assignment-actions";
import type {
  CrmTeam,
  CrmTeamColor,
  LeadAssignmentMode,
  LeadAssignmentRule,
  LeadRuleSource,
  LeadRuleStage,
} from "@/lib/crm/assignment-rules";
import type { StaffOption } from "@/components/admin/LeadsKanban";

interface LeadAssignmentRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  dealershipId: string;
  staffMembers: StaffOption[];
  rules: LeadAssignmentRule[];
  onRulesChange: (nextRules: LeadAssignmentRule[]) => void;
  teams: CrmTeam[];
  onTeamsChange: (nextTeams: CrmTeam[]) => void;
}

const SOURCE_LABELS: Record<LeadRuleSource, string> = {
  website_enquiry: "Website Enquiry",
  test_drive_booking: "Test Drive Booking",
  online_offer: "Online Offer",
  trade_in: "Trade-In Request",
  walk_in: "Walk-In",
  phone_call: "Phone Call",
};

const STAGE_LABELS: Record<LeadRuleStage, string> = {
  new: "New",
  contacted: "Contacted",
  test_drive_booked: "Test Drive",
  negotiating: "Negotiating",
  won: "Won / Sold",
  lost: "Lost",
};

const TEAM_COLORS: Array<{
  key: CrmTeamColor;
  label: string;
  dot: string;
  pill: string;
}> = [
  {
    key: "blue",
    label: "Blue",
    dot: "bg-blue-500",
    pill: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  },
  {
    key: "emerald",
    label: "Emerald",
    dot: "bg-emerald-500",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    key: "amber",
    label: "Amber",
    dot: "bg-amber-500",
    pill: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  {
    key: "purple",
    label: "Purple",
    dot: "bg-purple-500",
    pill: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800",
  },
  {
    key: "indigo",
    label: "Indigo",
    dot: "bg-indigo-500",
    pill: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  {
    key: "rose",
    label: "Rose",
    dot: "bg-rose-500",
    pill: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
];

function getTeamColorMeta(color: CrmTeamColor) {
  return TEAM_COLORS.find((c) => c.key === color) || TEAM_COLORS[0];
}

/**
 * 2-Tab Responsive Modal:
 * 1) Routing Rules — Route leads by Source, Pipeline Stage, Vehicle Condition, and Strategy
 *    (Round-Robin, Least Loaded, or Specific Member) to a CRM Team or staff pool.
 * 2) CRM Teams — Create named teams (e.g. Online BDC, Test Drive Desk, Negotiation Closers)
 *    and manage team members directly inside CRM.
 */
export function LeadAssignmentRulesModal({
  isOpen,
  onClose,
  dealershipId,
  staffMembers,
  rules,
  onRulesChange,
  teams,
  onTeamsChange,
}: LeadAssignmentRulesModalProps) {
  const [activeTab, setActiveTab] = useState<"rules" | "teams">("rules");

  // Rule form state
  const [name, setName] = useState("");
  const [priority, setPriority] = useState<number>(10);
  const [matchSource, setMatchSource] = useState<"" | LeadRuleSource>("");
  const [matchStage, setMatchStage] = useState<"" | LeadRuleStage>("");
  const [matchCondition, setMatchCondition] = useState<"" | "new" | "used">("");
  const [mode, setMode] = useState<LeadAssignmentMode>("round_robin");
  const [targetTeamId, setTargetTeamId] = useState<string>("");
  const [assigneeId, setAssigneeId] = useState<string>(staffMembers[0]?.id || "");
  const [roundRobinIds, setRoundRobinIds] = useState<string[]>([]);

  // Team form state
  const [teamName, setTeamName] = useState("");
  const [teamDesc, setTeamDesc] = useState("");
  const [teamColor, setTeamColor] = useState<CrmTeamColor>("blue");
  const [teamMemberIds, setTeamMemberIds] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const togglePoolMember = (id: string) => {
    setRoundRobinIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleNewTeamMember = (id: string) => {
    setTeamMemberIds((prev) =>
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
      matchStage: matchStage || null,
      matchVehicleCondition: matchCondition || null,
      teamId: mode !== "specific_user" ? targetTeamId || null : null,
      assignmentMode: mode,
      assigneeUserId: mode === "specific_user" ? assigneeId || null : null,
      assigneeName: mode === "specific_user" ? selectedStaff?.name || null : null,
      roundRobinUserIds:
        mode !== "specific_user" && !targetTeamId ? roundRobinIds : [],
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
    setMatchStage("");
    setMatchCondition("");
    setTargetTeamId("");
    setRoundRobinIds([]);
  };

  const handleToggleRule = async (rule: LeadAssignmentRule) => {
    setBusyId(rule.id);
    const nextActive = !rule.isActive;
    const res = await toggleLeadAssignmentRuleAction({
      dealershipId,
      ruleId: rule.id,
      isActive: nextActive,
    });
    setBusyId(null);
    if (!res.success) {
      setError(res.error || "Failed to update rule.");
      return;
    }
    onRulesChange(
      rules.map((r) => (r.id === rule.id ? { ...r, isActive: nextActive } : r))
    );
  };

  const handleDeleteRule = async (rule: LeadAssignmentRule) => {
    if (!confirm(`Delete auto-assignment rule "${rule.name}"?`)) return;
    setBusyId(rule.id);
    const res = await deleteLeadAssignmentRuleAction({
      dealershipId,
      ruleId: rule.id,
    });
    setBusyId(null);
    if (!res.success) {
      setError(res.error || "Failed to delete rule.");
      return;
    }
    onRulesChange(rules.filter((r) => r.id !== rule.id));
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const res = await createCrmTeamAction({
      dealershipId,
      name: teamName,
      description: teamDesc,
      color: teamColor,
      memberUserIds: teamMemberIds,
    });

    setSaving(false);
    if (!res.success || !res.team) {
      setError(res.error || "Failed to create CRM team.");
      return;
    }

    onTeamsChange([...teams, res.team]);
    setTeamName("");
    setTeamDesc("");
    setTeamMemberIds([]);
  };

  const handleToggleExistingTeamMember = async (team: CrmTeam, memberId: string) => {
    const nextMembers = team.memberUserIds.includes(memberId)
      ? team.memberUserIds.filter((id) => id !== memberId)
      : [...team.memberUserIds, memberId];

    setBusyId(team.id);
    onTeamsChange(
      teams.map((t) => (t.id === team.id ? { ...t, memberUserIds: nextMembers } : t))
    );
    const res = await updateCrmTeamMembersAction({
      dealershipId,
      teamId: team.id,
      memberUserIds: nextMembers,
    });
    setBusyId(null);
    if (!res.success) {
      onTeamsChange(teams);
      setError(res.error || "Failed to update team members.");
    }
  };

  const handleDeleteTeam = async (team: CrmTeam) => {
    if (!confirm(`Delete CRM Team "${team.name}"?`)) return;
    setBusyId(team.id);
    const res = await deleteCrmTeamAction({ dealershipId, teamId: team.id });
    setBusyId(null);
    if (!res.success) {
      setError(res.error || "Failed to delete team.");
      return;
    }
    onTeamsChange(teams.filter((t) => t.id !== team.id));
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
                CRM Teams &amp; Routing Strategies
              </h2>
              <p className="text-xs text-slate-500">
                Create specialized teams and auto-route leads by source, pipeline stage, and strategy.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close teams and routing modal"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Tab Navigation */}
        <div className="px-4 sm:px-6 pt-3 pb-0 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-slate-50/50 dark:bg-slate-900 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab("rules");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition ${
              activeTab === "rules"
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Routing Rules ({rules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("teams");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition ${
              activeTab === "teams"
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>CRM Teams ({teams.length})</span>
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

          {activeTab === "rules" ? (
            <>
              {/* Existing Rules List */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Active &amp; Saved Rules ({rules.length}) — Lower Priority Number Runs First
                </div>

                {rules.length === 0 ? (
                  <div className="p-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500 space-y-1">
                    <div className="font-bold text-slate-700 dark:text-slate-300">
                      No routing rules configured yet
                    </div>
                    <p>
                      Example: Route <strong>Website Enquiries</strong> via Round-Robin to your{" "}
                      <strong>Online Team</strong>, then auto-hand off leads in{" "}
                      <strong>Negotiating</strong> stage to your <strong>Senior Closers</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {rules.map((rule) => {
                      const isBusy = busyId === rule.id;
                      const matchedTeam = rule.teamId
                        ? teams.find((t) => t.id === rule.teamId)
                        : undefined;

                      const strategyPrefix =
                        rule.assignmentMode === "specific_user"
                          ? "Direct"
                          : rule.assignmentMode === "least_loaded"
                          ? "Least Loaded"
                          : "Round-Robin";

                      const targetLabel =
                        rule.assignmentMode === "specific_user"
                          ? staffMembers.find((s) => s.id === rule.assigneeUserId)?.name ||
                            rule.assigneeName ||
                            "Selected Staff"
                          : matchedTeam
                          ? `Team: ${matchedTeam.name}`
                          : rule.roundRobinUserIds.length > 0
                          ? `${rule.roundRobinUserIds.length} selected staff`
                          : "All active staff";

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
                              <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-semibold">
                                Stage: {rule.matchStage ? STAGE_LABELS[rule.matchStage] : "Any"}
                              </span>
                              {rule.matchVehicleCondition && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold capitalize">
                                  Stock: {rule.matchVehicleCondition}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                                {rule.assignmentMode === "least_loaded" ? (
                                  <Scale className="w-3 h-3" />
                                ) : rule.assignmentMode === "round_robin" ? (
                                  <RefreshCw className="w-3 h-3" />
                                ) : (
                                  <UserCheck className="w-3 h-3" />
                                )}
                                <span>
                                  {strategyPrefix} → {targetLabel}
                                </span>
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleRule(rule)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-[11px] transition disabled:opacity-50"
                            >
                              {rule.isActive ? "Pause" : "Activate"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteRule(rule)}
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
                  <span>Create New Routing Rule</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Rule Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Hand Off Negotiating Leads to Closers Team"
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Lead Source
                    </label>
                    <select
                      value={matchSource}
                      onChange={(e) => setMatchSource(e.target.value as "" | LeadRuleSource)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Any Source</option>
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
                      Pipeline Stage (Handoff)
                    </label>
                    <select
                      value={matchStage}
                      onChange={(e) => setMatchStage(e.target.value as "" | LeadRuleStage)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Any Stage (On New Lead)</option>
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="test_drive_booked">Test Drive</option>
                      <option value="negotiating">Negotiating</option>
                      <option value="won">Won / Sold</option>
                      <option value="lost">Lost</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Vehicle Stock
                    </label>
                    <select
                      value={matchCondition}
                      onChange={(e) => setMatchCondition(e.target.value as "" | "new" | "used")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Any (New or Used)</option>
                      <option value="new">New Cars Only</option>
                      <option value="used">Used Cars Only</option>
                    </select>
                  </div>
                </div>

                {/* Assignment Strategy */}
                <div className="space-y-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300">
                    Assignment Strategy
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setMode("round_robin")}
                      className={`p-3 rounded-xl border text-left transition flex items-start gap-2 ${
                        mode === "round_robin"
                          ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/30"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      }`}
                    >
                      <RefreshCw className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          Round-Robin
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Even 1-by-1 rotation across team.
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMode("least_loaded")}
                      className={`p-3 rounded-xl border text-left transition flex items-start gap-2 ${
                        mode === "least_loaded"
                          ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/30"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      }`}
                    >
                      <Scale className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          Least Loaded
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Picks member with fewest open leads.
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMode("specific_user")}
                      className={`p-3 rounded-xl border text-left transition flex items-start gap-2 ${
                        mode === "specific_user"
                          ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/30"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      }`}
                    >
                      <UserCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          Specific Member
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Always route to one chosen rep.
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
                  <div className="space-y-2.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Assign to CRM Team (Recommended)
                        </label>
                        <button
                          type="button"
                          onClick={() => setActiveTab("teams")}
                          className="text-[11px] font-bold text-blue-600 hover:underline"
                        >
                          + Manage / Create Teams
                        </button>
                      </div>
                      <select
                        value={targetTeamId}
                        onChange={(e) => setTargetTeamId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                      >
                        <option value="">Custom Staff Selection (or All Active Staff)</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            Team: {t.name} ({t.memberUserIds.length} members)
                          </option>
                        ))}
                      </select>
                    </div>

                    {!targetTeamId && (
                      <div>
                        <label className="block font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                          Or Pick Specific Staff Pool (leave empty = all active staff)
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {staffMembers.map((m) => {
                            const checked = roundRobinIds.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => togglePoolMember(m.id)}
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
                    <span>Save Routing Rule</span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            /* ================= TAB 2: CRM TEAMS ================= */
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 p-3 rounded-2xl">
                <div className="text-[11px] text-blue-900 dark:text-blue-200">
                  Group your staff into teams (e.g. <strong>Online Enquiries Desk</strong>,{" "}
                  <strong>Test Drive Team</strong>, <strong>Negotiation Closers</strong>) and link
                  them to Routing Rules.
                </div>
                <Link
                  href="/admin/team"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-bold text-[11px] shrink-0"
                >
                  <span>Invite Staff</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>

              {/* Existing Teams */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Your CRM Teams ({teams.length})
                </div>

                {teams.length === 0 ? (
                  <div className="p-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500 space-y-1">
                    <div className="font-bold text-slate-700 dark:text-slate-300">
                      No CRM teams created yet
                    </div>
                    <p>Create your first team below and pick which staff members belong to it.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {teams.map((team) => {
                      const colorMeta = getTeamColorMeta(team.color);
                      const isBusy = busyId === team.id;
                      return (
                        <div
                          key={team.id}
                          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${colorMeta.pill}`}
                                >
                                  <span className={`w-2 h-2 rounded-full ${colorMeta.dot}`} />
                                  {team.name}
                                </span>
                                <span className="text-[11px] text-slate-400 font-semibold">
                                  {team.memberUserIds.length} member
                                  {team.memberUserIds.length === 1 ? "" : "s"}
                                </span>
                              </div>
                              {team.description && (
                                <p className="text-[11px] text-slate-500 mt-1">{team.description}</p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteTeam(team)}
                              aria-label={`Delete team ${team.name}`}
                              className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="space-y-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Click staff to add / remove from this team:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {staffMembers.map((m) => {
                                const inTeam = team.memberUserIds.includes(m.id);
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleToggleExistingTeamMember(team, m.id)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                                      inTeam
                                        ? "border-blue-600 bg-blue-600 text-white"
                                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-500 hover:border-slate-300"
                                    }`}
                                  >
                                    {inTeam ? "✓ " : "+ "}
                                    {m.name} ({m.role})
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Create New Team Form */}
              <form
                onSubmit={handleCreateTeam}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3.5"
              >
                <div className="font-black text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>Create New CRM Team</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Team Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Negotiation & Closers Desk"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Description (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Handles online offers & finance closings"
                      value={teamDesc}
                      onChange={(e) => setTeamDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                    Team Badge Color
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {TEAM_COLORS.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setTeamColor(c.key)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                          teamColor === c.key
                            ? `${c.pill} ring-2 ring-blue-500/30`
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500"
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${c.dot}`} />
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                    Select Team Members
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {staffMembers.map((m) => {
                      const checked = teamMemberIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleNewTeamMember(m.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                            checked
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {checked ? "✓ " : "+ "}
                          {m.name} ({m.role})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-sm disabled:opacity-50 transition"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Users className="w-3.5 h-3.5" />
                    )}
                    <span>Create CRM Team</span>
                  </button>
                </div>
              </form>
            </>
          )}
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
