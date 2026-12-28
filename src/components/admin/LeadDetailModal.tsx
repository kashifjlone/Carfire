"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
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
  User,
  ChevronDown,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  FileText,
} from "lucide-react";
import { UnifiedLeadChatPanel } from "@/components/admin/UnifiedLeadChatPanel";
import type { LeadItem, StaffOption } from "@/components/admin/LeadsKanban";
import { hasLeadPhone } from "@/lib/crm/workflow";
import { formatAud, formatKm } from "@/lib/utils";
import {
  mapActivitiesToUnifiedTimeline,
  type ComposerChannel,
} from "@/lib/crm/omnichannel";
import {
  addLeadNoteAction,
  addLeadTaskAction,
  assignLeadStaffAction,
  getLeadActivitiesAction,
  getLeadTasksAction,
  getLeadVehiclePassportAction,
  toggleLeadTaskAction,
  type LeadActivityEntry,
  type LeadTaskEntry,
  type LeadVehiclePassportSummary,
} from "@/lib/crm/actions";

const STAGE_DOT_COLOR: Record<LeadItem["stage"], string> = {
  new: "bg-blue-500",
  contacted: "bg-amber-500",
  test_drive_booked: "bg-indigo-500",
  negotiating: "bg-purple-500",
  won: "bg-emerald-500",
  lost: "bg-slate-400",
};

interface LeadDetailModalProps {
  lead: LeadItem | null;
  initialTab?: "overview" | "chat" | "vehicle";
  dealershipId: string;
  dealershipName?: string;
  staffMembers?: StaffOption[];
  stages: Array<{
    key: LeadItem["stage"];
    label: string;
    badgeClass: string;
  }>;
  onClose: () => void;
  onStageChange: (leadId: string, stage: LeadItem["stage"]) => void;
  onAssigneeChange?: (leadId: string, userId: string | undefined) => void;
  onDeleteLead?: (lead: LeadItem) => void;
  onOpenSms?: (lead: LeadItem) => void;
  onCreateDeal?: (lead: LeadItem) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Clean 2-tab CRM Lead Detail Modal:
 * 1. Overview (Contact, vehicle, enquiry, quick actions, inline Follow-Up Tasks & Notes/Activity)
 * 2. Messages (Unified Omnichannel Hub: Live Chat, SMS, WhatsApp, Email, Call logs in one timeline)
 */
export function LeadDetailModal({
  lead,
  initialTab = "overview",
  dealershipId,
  dealershipName,
  staffMembers = [],
  stages,
  onClose,
  onStageChange,
  onAssigneeChange,
  onDeleteLead,
  onCreateDeal,
}: LeadDetailModalProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "chat" | "vehicle">("overview");
  const [chatChannel, setChatChannel] = useState<ComposerChannel>("sms");
  const [tasksOpen, setTasksOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [activities, setActivities] = useState<LeadActivityEntry[]>([]);
  const [tasks, setTasks] = useState<LeadTaskEntry[]>([]);
  const [vehiclePassport, setVehiclePassport] = useState<LeadVehiclePassportSummary | null>(null);
  const [loadingExtras, setLoadingExtras] = useState(false);

  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDueDate, setTaskDueDate] = useState(() =>
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [savingTask, setSavingTask] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [stageMenuOpen, setStageMenuOpen] = useState(false);
  const [pendingStage, setPendingStage] = useState<LeadItem["stage"] | null>(null);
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

  useEffect(() => {
    if (!lead) return;
    setActiveTab(initialTab);
    setChatChannel(
      lead.source === "Live Chat"
        ? "web_chat"
        : hasLeadPhone(lead.phone)
        ? "sms"
        : lead.email && lead.email.includes("@")
        ? "email"
        : "web_chat"
    );
    setStageMenuOpen(false);
    setPendingStage(null);
    setNoteText("");
    setTaskTitle("");
    setTasksOpen(false);
    setNotesOpen(false);
    setVehiclePassport(null);
    setLoadingExtras(true);

    Promise.all([
      getLeadActivitiesAction({ dealershipId, leadId: lead.id }),
      getLeadTasksAction({ dealershipId, leadId: lead.id }),
      lead.vehicleId
        ? getLeadVehiclePassportAction({ dealershipId, vehicleId: lead.vehicleId })
        : Promise.resolve({ success: true, passport: null }),
    ])
      .then(([actRes, taskRes, passportRes]) => {
        setLoadingExtras(false);
        if (actRes.success) setActivities(actRes.activities);
        if (taskRes.success) {
          setTasks(taskRes.tasks);
          if (taskRes.tasks.some((t) => !t.isCompleted)) {
            setTasksOpen(true);
          }
        }
        if (passportRes.success) {
          setVehiclePassport(passportRes.passport ?? null);
        }
      })
      .catch(() => setLoadingExtras(false));
  }, [lead, dealershipId, initialTab]);

  if (!lead) return null;

  const activeStage = stages.find((s) => s.key === lead.stage);
  const openTasksCount = tasks.filter((t) => !t.isCompleted).length;
  const chatCount = mapActivitiesToUnifiedTimeline(activities).length;
  const hasInterestedVehicle = Boolean(lead.vehicleId || lead.vehicleTitle);
  const vehicleHref = lead.vehicleSlug
    ? `/vehicles/${lead.vehicleSlug}`
    : `/admin/inventory?q=${encodeURIComponent(
        lead.vehicleStockNumber || lead.vehicleTitle || ""
      )}`;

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
      onAssigneeChange?.(lead.id, nextStaffId || undefined);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-detail-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-3.5 sm:px-6 pt-3.5 sm:pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5 sm:space-y-3 shrink-0">
          <div className="flex items-start gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs sm:text-sm flex items-center justify-center shrink-0 shadow-sm mt-0.5">
              {getInitials(lead.name)}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              {/* Row 1: Name + Stage + Date (left) | Source Badge + Close (right) */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <h3
                    id="lead-detail-title"
                    className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 truncate max-w-[180px] sm:max-w-none"
                  >
                    {lead.name}
                  </h3>
                  {activeStage && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${activeStage.badgeClass}`}
                    >
                      {activeStage.label}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 font-medium whitespace-nowrap">
                    <Calendar className="w-3 h-3 shrink-0" />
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

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {lead.source}
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close lead details"
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Row 2: Phone & Email (left) | Clickable Vehicle Hyperlink (right, below Source) */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0">
                  {lead.phone && (
                    <a
                      href={`tel:${lead.phone}`}
                      className="inline-flex items-center gap-1 font-mono font-semibold hover:text-blue-600 dark:hover:text-blue-400 transition"
                    >
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{lead.phone}</span>
                    </a>
                  )}
                  {lead.email && (
                    <span className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400 min-w-0">
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate max-w-[190px] sm:max-w-[230px]">
                        {lead.email}
                      </span>
                    </span>
                  )}
                </div>

                {lead.vehicleTitle && (
                  <a
                    href={vehicleHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open ${lead.vehicleTitle} in new tab`}
                    className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline min-w-0 transition ml-auto"
                  >
                    <Car className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-[210px] sm:max-w-[260px]">
                      {lead.vehicleTitle}
                      {lead.vehicleStockNumber ? ` (#${lead.vehicleStockNumber})` : ""}
                    </span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Clean Tab Navigation: Overview, Messages & Interested Vehicle Passport */}
          <div
            className={`grid ${
              hasInterestedVehicle ? "grid-cols-3" : "grid-cols-2"
            } gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] sm:text-xs font-bold`}
          >
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition whitespace-nowrap ${
                activeTab === "overview"
                  ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition whitespace-nowrap ${
                activeTab === "chat"
                  ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>Messages{chatCount > 0 ? ` (${chatCount})` : ""}</span>
            </button>
            {hasInterestedVehicle && (
              <button
                type="button"
                onClick={() => setActiveTab("vehicle")}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition whitespace-nowrap ${
                  activeTab === "vehicle"
                    ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Car className="w-3.5 h-3.5 shrink-0" />
                <span>Vehicle</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3.5 sm:space-y-4 text-xs flex-1 min-h-0">
          {activeTab === "overview" && (
            <>
              {/* Assigned Salesperson Row (Multi-Staff only) */}
              {staffMembers.length > 1 && (
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 px-3 sm:px-3.5 py-2.5">
                    <span className="text-slate-400 font-medium inline-flex items-center gap-1.5 shrink-0">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Assigned Salesperson</span>
                    </span>
                    <select
                      aria-label="Assign salesperson"
                      disabled={assigning}
                      value={lead.assignedUserId || ""}
                      onChange={(e) => void handleAssignStaff(e.target.value)}
                      className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-xs"
                    >
                      <option value="">Unassigned</option>
                      {staffMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.role})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Trade-In Photos (if present) */}
              {lead.tradeInPhotos && lead.tradeInPhotos.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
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
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

              {/* Inline Follow-Up Tasks Section (inside Overview) */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setTasksOpen((prev) => !prev)}
                  aria-expanded={tasksOpen}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition text-left"
                >
                  <span className="inline-flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                    <ListTodo className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Follow-Up Tasks</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        openTasksCount > 0
                          ? "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                          : "bg-slate-200/70 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                      }`}
                    >
                      {openTasksCount > 0 ? `${openTasksCount} open` : tasks.length}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                      tasksOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {tasksOpen && (
                  <div className="p-3 sm:p-3.5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <form onSubmit={handleAddTask} className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Add reminder (e.g. Call buyer to confirm Saturday test drive)"
                          value={taskTitle}
                          onChange={(e) => setTaskTitle(e.target.value)}
                          className="sm:col-span-7 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <input
                          type="date"
                          value={taskDueDate}
                          onChange={(e) => setTaskDueDate(e.target.value)}
                          className="sm:col-span-3 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                        <button
                          type="submit"
                          disabled={savingTask || !taskTitle.trim()}
                          className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50 transition"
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

                    {loadingExtras ? (
                      <div className="text-slate-400 flex items-center gap-2 py-2 justify-center">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Loading tasks...</span>
                      </div>
                    ) : tasks.length === 0 ? (
                      <div className="text-center py-2 text-[11px] text-slate-400">
                        No follow-up reminders yet.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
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
              </div>

              {/* Inline Notes & Activity History Section (inside Overview) */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setNotesOpen((prev) => !prev)}
                  aria-expanded={notesOpen}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition text-left"
                >
                  <span className="inline-flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                    <History className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Notes &amp; Activity</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {activities.length}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                      notesOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {notesOpen && (
                  <div className="p-3 sm:p-3.5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="space-y-2">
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

                    {loadingExtras ? (
                      <div className="text-slate-400 flex items-center gap-2 py-2 justify-center">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Loading activity log...</span>
                      </div>
                    ) : activities.length === 0 ? (
                      <div className="text-center py-2 text-[11px] text-slate-400">
                        No activity logged yet.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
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
              </div>
            </>
          )}

          {activeTab === "chat" && (
            <UnifiedLeadChatPanel
              lead={lead}
              dealershipId={dealershipId}
              dealershipName={dealershipName}
              activities={activities}
              initialChannel={chatChannel}
              onActivityAdded={(newActivity) =>
                setActivities((prev) => [newActivity, ...prev])
              }
              onActivitiesSynced={(fresh) => setActivities(fresh)}
            />
          )}

          {activeTab === "vehicle" && (
            <div className="space-y-3">
              {loadingExtras && !vehiclePassport ? (
                <div className="py-10 flex items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading vehicle passport details...</span>
                </div>
              ) : vehiclePassport ? (
                <>
                  {/* Passport Top Banner (Text-Only, No Photos) */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                          Verified Vehicle Passport
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                          {vehiclePassport.branchState} Statutory Notice
                        </span>
                        {vehiclePassport.condition && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                            {vehiclePassport.condition}
                          </span>
                        )}
                      </div>
                      <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 mt-1.5">
                        {vehiclePassport.title}
                      </h4>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Stock #{vehiclePassport.stockNumber} • {formatKm(vehiclePassport.odometerKm)}
                      </div>
                    </div>

                    {/* ACL s 48 Primary Drive-Away Price */}
                    <div className="sm:text-right shrink-0 p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                        Total Drive-Away (ACL s 48)
                      </div>
                      <div className="text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400 tabular-nums leading-tight mt-0.5">
                        {formatAud(vehiclePassport.totalDriveAwayCents)}
                      </div>
                      {vehiclePassport.egcCents != null && vehiclePassport.egcCents > 0 && (
                        <div className="text-[10.5px] text-slate-400 mt-0.5 tabular-nums">
                          Excl. Govt Charges: {formatAud(vehiclePassport.egcCents)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* PPSR Title Status & Statutory Warranty */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div
                      className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                        vehiclePassport.ppsrStatus === "clear"
                          ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900"
                          : "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900"
                      }`}
                    >
                      {vehiclePassport.ppsrStatus === "clear" ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="text-[11px] space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {vehiclePassport.ppsrStatus === "clear"
                            ? "PPSR Title Check: Clear Title Recorded"
                            : "PPSR Check Pending"}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {vehiclePassport.ppsrStatus === "clear"
                            ? "PPSR search completed prior to sale listing. Full AFSA PPSR & NEVDIS certificate available."
                            : "Confirm latest AFSA PPSR & NEVDIS certificate prior to contract."}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/50 flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div className="text-[11px] space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {vehiclePassport.warrantyClass}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {vehiclePassport.warrantySummary}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Vehicle Particulars Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px]">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        VIN
                      </div>
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-100 break-all mt-0.5">
                        {vehiclePassport.vin || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        Transmission
                      </div>
                      <div className="font-semibold capitalize text-slate-800 dark:text-slate-100 mt-0.5">
                        {vehiclePassport.transmission || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        Fuel Type
                      </div>
                      <div className="font-semibold capitalize text-slate-800 dark:text-slate-100 mt-0.5">
                        {vehiclePassport.fuelType || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        Body Type
                      </div>
                      <div className="font-semibold capitalize text-slate-800 dark:text-slate-100 mt-0.5">
                        {vehiclePassport.bodyType || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        Branch / Yard
                      </div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                        {vehiclePassport.branchName} ({vehiclePassport.branchState})
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        Availability
                      </div>
                      <div className="font-semibold capitalize text-slate-800 dark:text-slate-100 mt-0.5">
                        {vehiclePassport.availability.replace(/_/g, " ")} •{" "}
                        {vehiclePassport.publicationStatus}
                      </div>
                    </div>
                  </div>

                  {/* Optional Dealer Comments */}
                  {vehiclePassport.description && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-[11px]">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                        Dealer Comments
                      </div>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                        {vehiclePassport.description}
                      </p>
                    </div>
                  )}

                  {/* Quick Links to Open Passport or Full Listing */}
                  {vehiclePassport.slug && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <a
                        href={`/passport/${vehiclePassport.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Open Passport</span>
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </a>
                      <a
                        href={`/vehicles/${vehiclePassport.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition"
                      >
                        <Car className="w-3.5 h-3.5" />
                        <span>Open Vehicle Page</span>
                        <ExternalLink className="w-3 h-3 opacity-85" />
                      </a>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-center space-y-2">
                  <div className="font-bold text-slate-800 dark:text-slate-100">
                    {lead.vehicleTitle || "Interested Vehicle"}
                    {lead.vehicleStockNumber ? ` (#${lead.vehicleStockNumber})` : ""}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Detailed passport record is not linked to live inventory for this enquiry.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inline Stage Change Confirmation Banner (above footer) */}
        {pendingStage && (
          <div className="px-3.5 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-t border-amber-200 dark:border-amber-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
            <div className="text-[11.5px] text-amber-950 dark:text-amber-200">
              Move <strong>{lead.name}</strong> from{" "}
              <span className="font-bold">{activeStage?.label || lead.stage}</span> to{" "}
              <span className="font-bold text-blue-700 dark:text-blue-300">
                {stages.find((s) => s.key === pendingStage)?.label || pendingStage}
              </span>
              ?
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPendingStage(null)}
                className="px-2.5 py-1.5 sm:py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetStage = pendingStage;
                  setPendingStage(null);
                  onStageChange(lead.id, targetStage);
                }}
                className="px-3 py-1.5 sm:py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs transition"
              >
                Confirm Move
              </button>
            </div>
          </div>
        )}

        {/* Responsive Footer (2-Row Mobile Grid / Single Row Desktop) */}
        <div className="px-3.5 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            {/* Sleek Change Stage Dropdown Button (before Create Quote / Invoice) */}
            <div className="relative" ref={stageMenuRef}>
              <button
                type="button"
                onClick={() => setStageMenuOpen((prev) => !prev)}
                aria-expanded={stageMenuOpen}
                aria-haspopup="menu"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-400 dark:hover:border-blue-500 text-slate-800 dark:text-slate-100 text-[11.5px] sm:text-xs font-bold shadow-xs transition whitespace-nowrap"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    STAGE_DOT_COLOR[lead.stage] || "bg-blue-500"
                  }`}
                />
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
                  className="absolute left-0 bottom-full mb-2 w-52 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 z-50 space-y-0.5 text-xs"
                >
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Current: {activeStage?.label || lead.stage}
                  </div>
                  {stages.map((s) => {
                    const isSelected = lead.stage === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setStageMenuOpen(false);
                          if (s.key !== lead.stage) {
                            setPendingStage(s.key);
                          }
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left font-semibold transition ${
                          isSelected
                            ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              STAGE_DOT_COLOR[s.key] || "bg-slate-400"
                            }`}
                          />
                          <span>{s.label}</span>
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {onCreateDeal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateDeal(lead);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] sm:text-xs font-bold shadow-sm transition whitespace-nowrap"
              >
                <Receipt className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Quote / Invoice</span>
                <span className="hidden sm:inline">Create Quote / Invoice</span>
              </button>
            )}

            {onDeleteLead && (
              <button
                type="button"
                onClick={() => onDeleteLead(lead)}
                className="hidden sm:inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-bold transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            {onDeleteLead && (
              <button
                type="button"
                onClick={() => onDeleteLead(lead)}
                className="sm:hidden w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-bold transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`${
                onDeleteLead ? "w-full sm:w-auto" : "col-span-2 sm:w-auto"
              } px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition`}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
