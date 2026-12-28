"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Phone,
  Mail,
  MessageSquare,
  Car,
  Calendar,
  Camera,
  Lock,
  CheckCircle2,
  Send,
  History,
  PhoneCall,
  Loader2,
  Receipt,
  Trash2,
  CheckSquare,
  Square,
  Plus,
  UserCheck,
  ListTodo,
  ChevronDown,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  LayoutPanelLeft,
} from "lucide-react";
import { UnifiedLeadChatPanel } from "@/components/admin/UnifiedLeadChatPanel";
import { CreateDealModal } from "@/components/admin/CreateDealModal";
import type { LeadItem, StaffOption } from "@/components/admin/LeadsKanban";
import type { SellableVehicleOption } from "@/lib/deals/actions";
import type { StorefrontBranding } from "@/lib/branding/schema";
import { formatAud, formatKm } from "@/lib/utils";
import {
  mapActivitiesToUnifiedTimeline,
  type ComposerChannel,
} from "@/lib/crm/omnichannel";
import {
  addLeadNoteAction,
  addLeadTaskAction,
  assignLeadStaffAction,
  deleteLeadAction,
  toggleLeadTaskAction,
  updateLeadStageAction,
  type LeadActivityEntry,
  type LeadTaskEntry,
  type LeadVehiclePassportSummary,
} from "@/lib/crm/actions";

const STAGES: Array<{
  key: LeadItem["stage"];
  label: string;
  badgeClass: string;
  dotColor: string;
}> = [
  {
    key: "new",
    label: "New",
    badgeClass: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    dotColor: "bg-blue-500",
  },
  {
    key: "contacted",
    label: "Contacted",
    badgeClass: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    dotColor: "bg-amber-500",
  },
  {
    key: "test_drive_booked",
    label: "Test Drive",
    badgeClass: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    dotColor: "bg-indigo-500",
  },
  {
    key: "negotiating",
    label: "Negotiating",
    badgeClass: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
    dotColor: "bg-purple-500",
  },
  {
    key: "won",
    label: "Won / Sold",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    dotColor: "bg-emerald-500",
  },
  {
    key: "lost",
    label: "Lost",
    badgeClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    dotColor: "bg-slate-400",
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface LeadWorkspaceClientProps {
  initialLead: LeadItem;
  initialActivities: LeadActivityEntry[];
  initialTasks: LeadTaskEntry[];
  initialVehiclePassport: LeadVehiclePassportSummary | null;
  dealershipId: string;
  dealershipName?: string;
  staffMembers?: StaffOption[];
  branding?: StorefrontBranding;
  vehicles?: SellableVehicleOption[];
  initialMobileSection?: "details" | "messages";
  initialChannel?: ComposerChannel;
}

/**
 * Pro 2-Column CRM Lead Workspace (/admin/leads/[id]):
 * - Desktop: Left column (Follow-Up Tasks | Notes | Vehicle Passport) + Right column (Full-height Unified Messages Hub)
 * - Mobile: Clean 2-tab switcher (Details & Vehicle | Messages)
 */
export function LeadWorkspaceClient({
  initialLead,
  initialActivities,
  initialTasks,
  initialVehiclePassport,
  dealershipId,
  dealershipName,
  staffMembers = [],
  branding,
  vehicles = [],
  initialMobileSection = "details",
  initialChannel,
}: LeadWorkspaceClientProps) {
  const router = useRouter();
  const [lead, setLead] = useState<LeadItem>(initialLead);
  const [activities, setActivities] = useState<LeadActivityEntry[]>(initialActivities);
  const [tasks, setTasks] = useState<LeadTaskEntry[]>(initialTasks);
  const [vehiclePassport] = useState<LeadVehiclePassportSummary | null>(initialVehiclePassport);

  const hasInterestedVehicle = Boolean(lead.vehicleId || lead.vehicleTitle || vehiclePassport);
  const [leftTab, setLeftTab] = useState<"tasks" | "notes" | "vehicle">(
    hasInterestedVehicle && initialTasks.filter((t) => !t.isCompleted).length === 0
      ? "vehicle"
      : "tasks"
  );
  const [mobileSection, setMobileSection] = useState<"details" | "messages">(
    initialMobileSection
  );

  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDueDate, setTaskDueDate] = useState(() =>
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [savingTask, setSavingTask] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isDealOpen, setIsDealOpen] = useState(false);

  const [stageMenuOpen, setStageMenuOpen] = useState(false);
  const [pendingStage, setPendingStage] = useState<LeadItem["stage"] | null>(null);
  const [updatingStage, setUpdatingStage] = useState(false);
  const stageMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!stageMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (stageMenuRef.current && !stageMenuRef.current.contains(e.target as Node)) {
        setStageMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [stageMenuOpen]);

  const activeStage = STAGES.find((s) => s.key === lead.stage) || STAGES[0];
  const openTasksCount = tasks.filter((t) => !t.isCompleted).length;
  const chatCount = useMemo(() => mapActivitiesToUnifiedTimeline(activities).length, [activities]);

  const vehicleHref =
    vehiclePassport?.slug || lead.vehicleSlug
      ? `/vehicles/${vehiclePassport?.slug || lead.vehicleSlug}`
      : `/admin/inventory?q=${encodeURIComponent(
          lead.vehicleStockNumber || lead.vehicleTitle || ""
        )}`;

  const matchedDealVehicle = useMemo(() => {
    if (!lead.vehicleId) return null;
    return vehicles.find((v) => v.id === lead.vehicleId) || null;
  }, [lead.vehicleId, vehicles]);

  const handleStageConfirm = async (nextStage: LeadItem["stage"]) => {
    const prevStage = lead.stage;
    setPendingStage(null);
    setUpdatingStage(true);
    setLead((prev) => ({ ...prev, stage: nextStage }));

    const res = await updateLeadStageAction({
      dealershipId,
      leadId: lead.id,
      stage: nextStage,
    });
    setUpdatingStage(false);

    if (!res.success) {
      setLead((prev) => ({ ...prev, stage: prevStage }));
      alert(res.error || "Failed to update lead stage.");
      return;
    }

    if (res.reassignedUserId) {
      setLead((prev) => ({ ...prev, assignedUserId: res.reassignedUserId }));
    }
    setActivities((prev) => [
      {
        id: `stage-${Date.now()}`,
        activityType: "status_change",
        details: { stage: nextStage },
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleAssignStaff = async (nextStaffId: string) => {
    setAssigning(true);
    const member = staffMembers.find((m) => m.id === nextStaffId);
    const res = await assignLeadStaffAction({
      dealershipId,
      leadId: lead.id,
      assignedUserId: nextStaffId || null,
      assigneeName: member?.name,
    });
    setAssigning(false);
    if (res.success) {
      setLead((prev) => ({ ...prev, assignedUserId: nextStaffId || undefined }));
    }
  };

  const handleSaveNote = async (activityType: "note" | "call_logged") => {
    if (!noteText.trim()) return;
    setSavingNote(true);
    const res = await addLeadNoteAction({
      dealershipId,
      leadId: lead.id,
      note: noteText,
      activityType,
    });
    setSavingNote(false);
    if (res.success && res.activity) {
      setActivities((prev) => [res.activity!, ...prev]);
      setNoteText("");
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setSavingTask(true);
    const res = await addLeadTaskAction({
      dealershipId,
      leadId: lead.id,
      title: taskTitle,
      dueDate: taskDueDate,
    });
    setSavingTask(false);
    if (res.success && res.task) {
      setTasks((prev) => [...prev, res.task!]);
      setTaskTitle("");
    }
  };

  const handleToggleTask = async (task: LeadTaskEntry) => {
    const nextState = !task.isCompleted;
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, isCompleted: nextState } : t))
    );
    await toggleLeadTaskAction({
      dealershipId,
      taskId: task.id,
      isCompleted: nextState,
    });
  };

  const handleDelete = async () => {
    if (!confirm(`Delete lead for ${lead.name}? This cannot be undone.`)) return;
    setDeleting(true);
    const res = await deleteLeadAction({ dealershipId, leadId: lead.id });
    setDeleting(false);
    if (!res.success) {
      alert(res.error || "Failed to delete lead.");
      return;
    }
    router.push("/admin/leads");
    router.refresh();
  };

  return (
    <div className="space-y-3.5">
      {/* Top Bar: Back Link + Quick Pipeline Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/admin/leads"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Leads</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sleek Change Stage Dropdown */}
          <div className="relative" ref={stageMenuRef}>
            <button
              type="button"
              disabled={updatingStage}
              onClick={() => setStageMenuOpen((prev) => !prev)}
              aria-expanded={stageMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400 text-slate-800 dark:text-slate-100 text-xs font-bold shadow-2xs transition whitespace-nowrap"
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${activeStage.dotColor}`} />
              <span>Change Stage</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ${
                  stageMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {stageMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1.5 w-52 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 z-50 space-y-0.5 text-xs"
              >
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Current: {activeStage.label}
                </div>
                {STAGES.map((s) => {
                  const isSelected = lead.stage === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setStageMenuOpen(false);
                        if (s.key !== lead.stage) setPendingStage(s.key);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left font-semibold transition ${
                        isSelected
                          ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                          : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${s.dotColor}`} />
                        <span>{s.label}</span>
                      </span>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsDealOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition whitespace-nowrap"
          >
            <Receipt className="w-3.5 h-3.5 shrink-0" />
            <span>Create Quote / Invoice</span>
          </button>

          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleDelete()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-bold transition disabled:opacity-50"
          >
            {deleting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Delete</span>
          </button>
        </div>
      </div>

      {/* Inline Stage Change Confirmation Banner */}
      {pendingStage && (
        <div className="px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs text-amber-950 dark:text-amber-200">
            Move <strong>{lead.name}</strong> from{" "}
            <span className="font-bold">{activeStage.label}</span> to{" "}
            <span className="font-bold text-blue-700 dark:text-blue-300">
              {STAGES.find((s) => s.key === pendingStage)?.label || pendingStage}
            </span>
            ?
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPendingStage(null)}
              className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleStageConfirm(pendingStage)}
              className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition"
            >
              Confirm Move
            </button>
          </div>
        </div>
      )}

      {/* Sleek Buyer Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm mt-0.5">
            {getInitials(lead.name)}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate">
                  {lead.name}
                </h1>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap ${activeStage.badgeClass}`}
                >
                  {activeStage.label}
                </span>
              </div>

              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {lead.source}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 min-w-0">
                {lead.phone && (
                  <a
                    href={`tel:${lead.phone}`}
                    className="inline-flex items-center gap-1 font-mono font-semibold hover:text-blue-600 dark:hover:text-blue-400 transition"
                  >
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{lead.phone}</span>
                  </a>
                )}
                {lead.email && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400 min-w-0">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate max-w-[220px] sm:max-w-[280px]">{lead.email}</span>
                  </span>
                )}
                {lead.vehicleTitle && (
                  <a
                    href={vehicleHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open ${lead.vehicleTitle} in new tab`}
                    className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline min-w-0 transition"
                  >
                    <Car className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-[220px] sm:max-w-[280px]">
                      {lead.vehicleTitle}
                      {lead.vehicleStockNumber ? ` (#${lead.vehicleStockNumber})` : ""}
                    </span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                  </a>
                )}
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium whitespace-nowrap ml-auto">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {Number.isNaN(new Date(lead.createdAt).getTime())
                    ? lead.createdAt
                    : new Date(lead.createdAt).toLocaleString("en-AU", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Section Switcher (< lg) */}
      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold shadow-2xs">
        <button
          type="button"
          onClick={() => setMobileSection("details")}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition ${
            mobileSection === "details"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <LayoutPanelLeft className="w-3.5 h-3.5" />
          <span>Details &amp; Vehicle</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileSection("messages")}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition ${
            mobileSection === "messages"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Messages{chatCount > 0 ? ` (${chatCount})` : ""}</span>
        </button>
      </div>

      {/* Pro 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (lg:col-span-5): Salesperson + Follow-Up / Notes / Vehicle Passport */}
        <div
          className={`lg:col-span-5 space-y-3 text-xs ${
            mobileSection === "messages" ? "hidden lg:block" : "block"
          }`}
        >
          {/* Assigned Salesperson Bar (Multi-staff only) */}
          {staffMembers.length > 1 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-2xs">
              <span className="text-slate-500 font-semibold inline-flex items-center gap-1.5 shrink-0">
                <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>Assigned Rep</span>
              </span>
              <select
                aria-label="Assign salesperson"
                disabled={assigning}
                value={lead.assignedUserId || ""}
                onChange={(e) => void handleAssignStaff(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-xs max-w-[220px]"
              >
                <option value="">Unassigned</option>
                {staffMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Trade-In Photos (if present) */}
          {lead.tradeInPhotos && lead.tradeInPhotos.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-blue-600" />
                  <span>{lead.tradeInPhotos.length} Trade-In Photo(s)</span>
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-600">
                  <Lock className="w-3 h-3" />
                  Private R2
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {lead.tradeInPhotos.map((p) => (
                  <div
                    key={p.slot}
                    title={`${p.slot.toUpperCase()} (${p.key})`}
                    className="aspect-square rounded-lg bg-slate-200 dark:bg-slate-700 overflow-hidden flex items-center justify-center border border-slate-300 dark:border-slate-600"
                  >
                    {p.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.previewUrl}
                        alt={`Trade-in ${p.slot}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        {p.slot}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Left Column Tabbed Workspace Card: Follow-Up | Notes | Vehicle */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
            <div
              role="tablist"
              aria-label="Lead details tabs"
              className={`grid ${
                hasInterestedVehicle ? "grid-cols-3" : "grid-cols-2"
              } border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === "tasks"}
                onClick={() => setLeftTab("tasks")}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-[11px] font-bold border-b-2 transition whitespace-nowrap ${
                  leftTab === "tasks"
                    ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <ListTodo className="w-3.5 h-3.5 shrink-0" />
                <span>Follow-Up</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                    openTasksCount > 0
                      ? "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                      : "bg-slate-200/70 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                  }`}
                >
                  {openTasksCount > 0 ? openTasksCount : tasks.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={leftTab === "notes"}
                onClick={() => setLeftTab("notes")}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-[11px] font-bold border-b-2 transition whitespace-nowrap ${
                  leftTab === "notes"
                    ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>Notes</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {activities.length}
                </span>
              </button>

              {hasInterestedVehicle && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === "vehicle"}
                  onClick={() => setLeftTab("vehicle")}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-[11px] font-bold border-b-2 transition whitespace-nowrap ${
                    leftTab === "vehicle"
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <Car className="w-3.5 h-3.5 shrink-0" />
                  <span>Vehicle</span>
                </button>
              )}
            </div>

            {/* Sub-tab 1: Follow-Up Tasks */}
            {leftTab === "tasks" && (
              <div className="p-3 space-y-2.5">
                <form onSubmit={handleAddTask} className="space-y-2">
                  <input
                    type="text"
                    required
                    placeholder="Add reminder (e.g. Call buyer to confirm test drive)"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <button
                      type="submit"
                      disabled={savingTask || !taskTitle.trim()}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50 transition shrink-0"
                    >
                      {savingTask ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>Add</span>
                    </button>
                  </div>
                </form>

                {tasks.length === 0 ? (
                  <div className="text-center py-6 text-[11px] text-slate-400">
                    No follow-up reminders yet. Schedule one above so this buyer is never forgotten.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-0.5">
                    {tasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => void handleToggleTask(task)}
                        className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-left transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {task.isCompleted ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={`truncate font-semibold ${
                              task.isCompleted
                                ? "line-through text-slate-400"
                                : "text-slate-800 dark:text-slate-200"
                            }`}
                          >
                            {task.title}
                          </span>
                        </div>
                        <span className="text-[10.5px] text-slate-400 shrink-0">
                          Due{" "}
                          {new Date(task.dueDate).toLocaleDateString("en-AU", {
                            day: "2-digit",
                            month: "short",
                          })}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 2: Notes & Activity */}
            {leftTab === "notes" && (
              <div className="p-3 space-y-2.5">
                <div className="space-y-1.5">
                  <textarea
                    rows={2}
                    placeholder="Write an internal sales note or summary of your call..."
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingNote || !noteText.trim()}
                      onClick={() => void handleSaveNote("call_logged")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-[11px] font-bold disabled:opacity-50 transition"
                    >
                      <PhoneCall className="w-3 h-3 text-emerald-600" />
                      <span>Log Call</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingNote || !noteText.trim()}
                      onClick={() => void handleSaveNote("note")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold disabled:opacity-50 transition"
                    >
                      {savingNote ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Send className="w-3 h-3" />
                      )}
                      <span>Save Note</span>
                    </button>
                  </div>
                </div>

                {activities.length === 0 ? (
                  <div className="text-center py-6 text-[11px] text-slate-400">
                    No activity logged yet.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5">
                    {activities.map((act) => {
                      const summary =
                        typeof act.details.note === "string"
                          ? act.details.note
                          : typeof act.details.body === "string"
                          ? act.details.body
                          : typeof act.details.stage === "string"
                          ? `Stage updated to ${act.details.stage.replace(/_/g, " ")}`
                          : act.activityType.replace(/_/g, " ");
                      return (
                        <div
                          key={act.id}
                          className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-[11px]"
                        >
                          <div className="min-w-0 break-words">
                            <span className="font-bold uppercase text-[9px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 mr-1.5">
                              {act.activityType.replace(/_/g, " ")}
                            </span>
                            <span className="text-slate-700 dark:text-slate-200">{summary}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {new Date(act.createdAt).toLocaleDateString("en-AU", {
                              day: "2-digit",
                              month: "short",
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 3: Text-Only Vehicle Passport Details */}
            {leftTab === "vehicle" && (
              <div className="p-3 space-y-2.5">
                {vehiclePassport ? (
                  <>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-2.5 flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                            Verified Passport
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                            {vehiclePassport.branchState} Notice
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <h4 className="text-sm font-black text-slate-900 dark:text-slate-100 leading-tight">
                            {vehiclePassport.title}
                          </h4>
                          {vehiclePassport.condition && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                              {vehiclePassport.condition}
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5">
                          Stock #{vehiclePassport.stockNumber} • {formatKm(vehiclePassport.odometerKm)}
                        </div>
                      </div>

                      <div className="text-right shrink-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                        <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-400">
                          Drive-Away (ACL s 48)
                        </div>
                        <div className="text-base font-black text-blue-600 dark:text-blue-400 tabular-nums leading-tight">
                          {formatAud(vehiclePassport.totalDriveAwayCents)}
                        </div>
                        {vehiclePassport.egcCents != null && vehiclePassport.egcCents > 0 && (
                          <div className="text-[9.5px] text-slate-400 tabular-nums">
                            Excl. Govt: {formatAud(vehiclePassport.egcCents)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div
                        className={`px-2.5 py-2 rounded-xl border flex items-start gap-2 ${
                          vehiclePassport.ppsrStatus === "clear"
                            ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900"
                            : "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900"
                        }`}
                      >
                        {vehiclePassport.ppsrStatus === "clear" ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div className="text-[10.5px] leading-snug">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {vehiclePassport.ppsrStatus === "clear"
                              ? "PPSR: Clear Title Recorded"
                              : "PPSR Check Pending"}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">
                            {vehiclePassport.ppsrStatus === "clear"
                              ? "PPSR search completed prior to listing. AFSA PPSR & NEVDIS certificate available."
                              : "Confirm latest AFSA PPSR & NEVDIS certificate prior to contract."}
                          </p>
                        </div>
                      </div>

                      <div className="px-2.5 py-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/50 flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                        <div className="text-[10.5px] leading-snug">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {vehiclePassport.warrantyClass}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">
                            {vehiclePassport.warrantySummary}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 text-[10.5px]">
                      <div className="col-span-2">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                          VIN
                        </div>
                        <div className="font-mono font-bold text-slate-800 dark:text-slate-100 break-all">
                          {vehiclePassport.vin || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                          Transmission
                        </div>
                        <div className="font-semibold capitalize text-slate-800 dark:text-slate-100">
                          {vehiclePassport.transmission || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                          Fuel Type
                        </div>
                        <div className="font-semibold capitalize text-slate-800 dark:text-slate-100">
                          {vehiclePassport.fuelType || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                          Body Type
                        </div>
                        <div className="font-semibold capitalize text-slate-800 dark:text-slate-100">
                          {vehiclePassport.bodyType || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                          Branch / Yard
                        </div>
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {vehiclePassport.branchName} ({vehiclePassport.branchState})
                        </div>
                      </div>
                      <div className="col-span-2">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                          Availability
                        </div>
                        <div className="font-semibold capitalize text-slate-800 dark:text-slate-100">
                          {vehiclePassport.availability.replace(/_/g, " ")} •{" "}
                          {vehiclePassport.publicationStatus}
                        </div>
                      </div>
                    </div>

                    {vehiclePassport.description && (
                      <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-[10.5px]">
                        <div className="text-[9px] uppercase tracking-wider font-bold text-slate-400 mb-0.5">
                          Dealer Comments
                        </div>
                        <p className="text-slate-700 dark:text-slate-200 leading-snug whitespace-pre-line">
                          {vehiclePassport.description}
                        </p>
                      </div>
                    )}

                    {vehiclePassport.slug && (
                      <div className="flex justify-end">
                        <a
                          href={`/vehicles/${vehiclePassport.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition"
                        >
                          <Car className="w-3.5 h-3.5" />
                          <span>Open Vehicle Page</span>
                          <ExternalLink className="w-3 h-3 opacity-85" />
                        </a>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="py-6 text-center text-slate-400 text-[11px]">
                    {lead.vehicleTitle || "No linked inventory vehicle"}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (lg:col-span-7): Full-Height Unified Omnichannel Messages Hub */}
        <div
          className={`lg:col-span-7 ${
            mobileSection === "details" ? "hidden lg:block" : "block"
          }`}
        >
          <UnifiedLeadChatPanel
            lead={lead}
            dealershipId={dealershipId}
            dealershipName={dealershipName}
            activities={activities}
            initialChannel={initialChannel}
            onActivityAdded={(newActivity) =>
              setActivities((prev) => [newActivity, ...prev])
            }
            onActivitiesSynced={(fresh) => setActivities(fresh)}
            className="h-[68dvh] lg:h-[calc(100vh-230px)] lg:min-h-[500px] lg:max-h-[700px] shadow-sm"
          />
        </div>
      </div>

      {/* Create Quote / Deposit / Tax Invoice Modal (zero double-modal!) */}
      <CreateDealModal
        isOpen={isDealOpen}
        onClose={() => setIsDealOpen(false)}
        dealershipId={dealershipId}
        dealershipName={dealershipName}
        branding={branding}
        preselectedVehicle={matchedDealVehicle}
        prefillBuyer={{
          leadId: lead.id,
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
        }}
      />
    </div>
  );
}
