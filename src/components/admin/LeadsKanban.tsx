"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Phone,
  Mail,
  Car,
  Search,
  X,
  LayoutGrid,
  List,
  Eye,
  Clock,
  Plus,
  Loader2,
  MessageSquare,
  Sparkles,
  CalendarCheck,
  Trophy,
  TrendingUp,
  ChevronDown,
  ChevronRight,
  Zap,
  UserCheck,
  AlertTriangle,
  Inbox,
  BookUser,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import {
  assignLeadStaffAction,
  createManualLeadAction,
  deleteLeadAction,
  updateLeadStageAction,
} from "@/lib/crm/actions";
import {
  buildLeadEmailReplyHref,
  buildLeadWhatsAppReplyUrl,
  getCrmTeamMode,
  getLeadSlaBadge,
  hasLeadPhone,
  matchesOwnerFilter,
  type CrmOwnerFilter,
} from "@/lib/crm/workflow";
import {
  buildContactsFromRecords,
  filterContacts,
  type RawCustomerRecord,
} from "@/lib/crm/contacts";
import { LeadSmsModal } from "@/components/admin/LeadSmsModal";
import { LeadDetailModal } from "@/components/admin/LeadDetailModal";
import { LeadAssignmentRulesModal } from "@/components/admin/LeadAssignmentRulesModal";
import { InboundEmailSetupModal } from "@/components/admin/InboundEmailSetupModal";
import { CreateDealModal } from "@/components/admin/CreateDealModal";
import { ContactsDirectoryView } from "@/components/admin/ContactsDirectoryView";
import type { SellableVehicleOption } from "@/lib/deals/actions";
import type { StorefrontBranding } from "@/lib/branding/schema";
import type { CrmTeam, LeadAssignmentRule } from "@/lib/crm/assignment-rules";

export interface TradeInPhotoAttachment {
  slot: "front" | "rear" | "interior" | "odometer";
  key: string;
  previewUrl?: string;
}

export interface LeadItem {
  id: string;
  customerId?: string;
  name: string;
  email: string;
  phone: string;
  vehicleId?: string;
  vehicleBranchId?: string;
  vehicleStockNumber?: string;
  vehicleTitle?: string;
  assignedUserId?: string;
  source: string;
  stage: "new" | "contacted" | "test_drive_booked" | "negotiating" | "won" | "lost";
  createdAt: string;
  message?: string;
  latestNote?: string;
  tradeInPhotos?: TradeInPhotoAttachment[];
}

export interface StaffOption {
  id: string;
  name: string;
  role: string;
}

const STAGES: Array<{
  key: LeadItem["stage"];
  label: string;
  topBar: string;
  badgeClass: string;
}> = [
  {
    key: "new",
    label: "New",
    topBar: "bg-blue-500",
    badgeClass: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  },
  {
    key: "contacted",
    label: "Contacted",
    topBar: "bg-amber-500",
    badgeClass: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  {
    key: "test_drive_booked",
    label: "Test Drive",
    topBar: "bg-indigo-500",
    badgeClass: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  {
    key: "negotiating",
    label: "Negotiating",
    topBar: "bg-purple-500",
    badgeClass: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
  },
  {
    key: "won",
    label: "Won / Sold",
    topBar: "bg-emerald-500",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  {
    key: "lost",
    label: "Lost",
    topBar: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
];

const KANBAN_STAGES = STAGES.filter((s) => s.key !== "lost");

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return isoDate;
  const diffMins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-AU", { day: "2-digit", month: "short" });
}

interface LeadsKanbanProps {
  initialLeads: LeadItem[];
  initialCustomers?: RawCustomerRecord[];
  dealershipId: string;
  dealershipName?: string;
  dealershipSlug?: string;
  primaryDomain?: string | null;
  platformInboundDomain?: string;
  currentUserId?: string;
  currentUserRole?: string;
  dataSource?: "supabase" | "demo";
  branding?: StorefrontBranding;
  vehicles?: SellableVehicleOption[];
  staffMembers?: StaffOption[];
  initialAssignmentRules?: LeadAssignmentRule[];
  initialTeams?: CrmTeam[];
}

export function LeadsKanban({
  initialLeads,
  initialCustomers = [],
  dealershipId,
  dealershipName,
  dealershipSlug,
  primaryDomain,
  platformInboundDomain,
  currentUserId,
  currentUserRole,
  dataSource = "supabase",
  branding,
  vehicles = [],
  staffMembers = [],
  initialAssignmentRules = [],
  initialTeams = [],
}: LeadsKanbanProps) {
  const { isTeamMode, canManageRules, defaultOwnerFilter } = getCrmTeamMode({
    staffCount: staffMembers.length,
    currentUserRole,
  });

  const [leads, setLeads] = useState<LeadItem[]>(initialLeads);
  const [assignmentRules, setAssignmentRules] =
    useState<LeadAssignmentRule[]>(initialAssignmentRules);
  const [crmTeams, setCrmTeams] = useState<CrmTeam[]>(initialTeams);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isEmailSetupOpen, setIsEmailSetupOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "board" | "contacts">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<"all" | "active" | LeadItem["stage"]>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [ownerFilter, setOwnerFilter] = useState<CrmOwnerFilter>(defaultOwnerFilter);
  const [claimingLeadId, setClaimingLeadId] = useState<string | null>(null);
  const [smsLead, setSmsLead] = useState<LeadItem | null>(null);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [dealLead, setDealLead] = useState<LeadItem | null>(null);
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [expandedStage, setExpandedStage] = useState<LeadItem["stage"] | null>(() => {
    const firstNonEmpty = STAGES.find((s) =>
      initialLeads.some((l) => l.stage === s.key)
    );
    return firstNonEmpty?.key ?? null;
  });

  const toggleStageSection = (stageKey: LeadItem["stage"]) => {
    setExpandedStage((prev) => (prev === stageKey ? null : stageKey));
  };

  // Manual Walk-In / Phone Lead modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addPhone, setAddPhone] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addSource, setAddSource] = useState("Walk-In");
  const [addVehicleId, setAddVehicleId] = useState("");
  const [addCustomVehicleTitle, setAddCustomVehicleTitle] = useState("");
  const [addMessage, setAddMessage] = useState("");
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const leadsById = useMemo(() => {
    const map = new Map<string, LeadItem>();
    for (const l of leads) map.set(l.id, l);
    return map;
  }, [leads]);

  const allContacts = useMemo(
    () => buildContactsFromRecords({ customers: initialCustomers, leads }),
    [initialCustomers, leads]
  );

  const filteredContacts = useMemo(
    () => filterContacts(allContacts, searchQuery, sourceFilter),
    [allContacts, searchQuery, sourceFilter]
  );

  // Live KPI metrics synced automatically with `leads` state
  const kpis = useMemo(() => {
    const newCount = leads.filter((l) => l.stage === "new").length;
    const activeCount = leads.filter(
      (l) => l.stage === "contacted" || l.stage === "test_drive_booked" || l.stage === "negotiating"
    ).length;
    const testDriveCount = leads.filter((l) => l.stage === "test_drive_booked").length;
    const wonCount = leads.filter((l) => l.stage === "won").length;
    const winPct = leads.length > 0 ? ((wonCount / leads.length) * 100).toFixed(1) : "0.0";
    return { newCount, activeCount, testDriveCount, wonCount, winPct };
  }, [leads]);

  const sources = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.source) set.add(l.source);
    }
    return Array.from(set);
  }, [leads]);

  const staffNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of staffMembers) map.set(s.id, s.name);
    return map;
  }, [staffMembers]);

  const ownershipCounts = useMemo(() => {
    const mine = currentUserId
      ? leads.filter((l) => l.assignedUserId === currentUserId).length
      : 0;
    const unassigned = leads.filter((l) => !l.assignedUserId).length;
    return { mine, unassigned, all: leads.length };
  }, [leads, currentUserId]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (
        isTeamMode &&
        !matchesOwnerFilter({
          assignedUserId: l.assignedUserId,
          ownerFilter,
          currentUserId,
        })
      ) {
        return false;
      }
      if (stageFilter === "active") {
        if (!["contacted", "test_drive_booked", "negotiating"].includes(l.stage)) return false;
      } else if (stageFilter !== "all" && l.stage !== stageFilter) {
        return false;
      }
      if (sourceFilter !== "all" && l.source !== sourceFilter) return false;
      if (q) {
        const hay = `${l.name} ${l.phone} ${l.email} ${l.vehicleTitle || ""} ${l.message || ""} ${l.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, searchQuery, stageFilter, sourceFilter, isTeamMode, ownerFilter, currentUserId]);

  useEffect(() => {
    if (stageFilter !== "all" && stageFilter !== "active") {
      setExpandedStage(stageFilter);
      return;
    }
    const visibleStages = STAGES.filter((s) =>
      filteredLeads.some((l) => l.stage === s.key)
    );
    if (visibleStages.length === 0) return;
    if (expandedStage && !visibleStages.some((s) => s.key === expandedStage)) {
      setExpandedStage(visibleStages[0].key);
    }
  }, [stageFilter, filteredLeads, expandedStage]);

  const handleClaimLead = async (lead: LeadItem) => {
    if (!currentUserId) return;
    const myName = staffNameById.get(currentUserId) || "Me";
    setClaimingLeadId(lead.id);
    setLeads((prev) =>
      prev.map((l) => (l.id === lead.id ? { ...l, assignedUserId: currentUserId } : l))
    );
    const res = await assignLeadStaffAction({
      dealershipId,
      leadId: lead.id,
      assignedUserId: currentUserId,
      assigneeName: myName,
    });
    setClaimingLeadId(null);
    if (!res.success) {
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, assignedUserId: lead.assignedUserId } : l))
      );
      alert(res.error || "Could not claim lead.");
    }
  };

  const detailLead = detailLeadId ? leads.find((l) => l.id === detailLeadId) ?? null : null;

  const matchedDealVehicle = useMemo(() => {
    if (!dealLead?.vehicleId) return null;
    return vehicles.find((v) => v.id === dealLead.vehicleId) || null;
  }, [dealLead, vehicles]);

  const handleStageChange = async (leadId: string, newStage: LeadItem["stage"]) => {
    const prevLead = leads.find((l) => l.id === leadId);
    if (!prevLead || prevLead.stage === newStage) return;

    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, stage: newStage } : l)));

    const res = await updateLeadStageAction({
      dealershipId,
      leadId,
      stage: newStage,
    });

    if (!res.success) {
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, stage: prevLead.stage } : l))
      );
      alert(res.error || "Failed to update lead stage");
    } else if (res.reassignedUserId) {
      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId ? { ...l, assignedUserId: res.reassignedUserId } : l
        )
      );
    }
  };

  const handleDeleteLead = async (lead: LeadItem) => {
    if (!confirm(`Delete lead for ${lead.name}? This cannot be undone.`)) return;
    const res = await deleteLeadAction({ dealershipId, leadId: lead.id });
    if (!res.success) {
      alert(res.error || "Failed to delete lead.");
      return;
    }
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    setDetailLeadId(null);
  };

  const handleCreateManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setAddSaving(true);
    const pickedVehicle = vehicles.find((v) => v.id === addVehicleId);
    const resolvedVehicleTitle = pickedVehicle
      ? `${pickedVehicle.year} ${pickedVehicle.make} ${pickedVehicle.model}`
      : addCustomVehicleTitle.trim() || undefined;

    const res = await createManualLeadAction({
      dealershipId,
      name: addName,
      phone: addPhone,
      email: addEmail,
      source: addSource,
      vehicleId: pickedVehicle?.id,
      vehicleTitle: resolvedVehicleTitle,
      message: addMessage,
    });
    setAddSaving(false);
    if (!res.success || !res.lead) {
      setAddError(res.error || "Failed to add lead.");
      return;
    }
    const createdLead: LeadItem = {
      ...res.lead,
      vehicleStockNumber: pickedVehicle?.stockNumber || res.lead.vehicleStockNumber,
    };
    setLeads((prev) => [createdLead, ...prev]);
    setAddName("");
    setAddPhone("");
    setAddEmail("");
    setAddVehicleId("");
    setAddCustomVehicleTitle("");
    setAddMessage("");
    setIsAddOpen(false);
  };

  const renderQuickReplyButtons = (lead: LeadItem, compact = false) => {
    const phoneReady = hasLeadPhone(lead.phone);
    const whatsAppHref = buildLeadWhatsAppReplyUrl({
      name: lead.name,
      phone: lead.phone,
      vehicleTitle: lead.vehicleTitle,
      dealershipName,
    });
    const emailHref = buildLeadEmailReplyHref({
      name: lead.name,
      email: lead.email,
      vehicleTitle: lead.vehicleTitle,
      dealershipName,
    });

    const sizeClass = compact ? "w-7 h-7" : "w-7 h-7";
    const iconClass = "w-3.5 h-3.5 shrink-0";

    return (
      <>
        <button
          type="button"
          draggable={false}
          disabled={!phoneReady}
          onClick={(e) => {
            e.stopPropagation();
            setSmsLead(lead);
          }}
          title={phoneReady ? `SMS ${lead.name}` : "No phone number"}
          aria-label={`SMS ${lead.name}`}
          className={`inline-flex items-center justify-center rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50/80 dark:bg-sky-950/40 text-sky-600 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition disabled:opacity-35 disabled:cursor-not-allowed ${sizeClass}`}
        >
          <MessageSquare className={iconClass} />
        </button>

        {whatsAppHref ? (
          <a
            href={whatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            title={`WhatsApp ${lead.name}`}
            aria-label={`WhatsApp ${lead.name}`}
            className={`inline-flex items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/80 dark:bg-emerald-950/40 text-[#25D366] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition ${sizeClass}`}
          >
            <WhatsAppIcon className="w-4 h-4 shrink-0" />
          </a>
        ) : (
          <span
            aria-disabled="true"
            title="No phone number"
            className={`inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 opacity-35 cursor-not-allowed ${sizeClass}`}
          >
            <WhatsAppIcon className="w-4 h-4 shrink-0" />
          </span>
        )}

        {emailHref ? (
          <a
            href={emailHref}
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            title={`Email ${lead.name}`}
            aria-label={`Email ${lead.name}`}
            className={`inline-flex items-center justify-center rounded-lg border border-violet-200 dark:border-violet-800/80 bg-violet-50/80 dark:bg-violet-950/40 text-violet-600 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 transition ${sizeClass}`}
          >
            <Mail className={iconClass} />
          </a>
        ) : (
          <span
            aria-disabled="true"
            title="No email address"
            className={`inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 opacity-35 cursor-not-allowed ${sizeClass}`}
          >
            <Mail className={iconClass} />
          </span>
        )}
      </>
    );
  };

  return (
    <div className="space-y-4">
      {/* Clean Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight">Leads &amp; CRM</h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                dataSource === "supabase"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
              }`}
            >
              {dataSource === "supabase" ? "Live DB" : "Demo"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track buyer enquiries, offers, test drives, follow-up tasks, and quotes in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageRules && (
            <>
              <button
                type="button"
                onClick={() => setIsEmailSetupOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 hover:bg-violet-100 text-xs font-bold transition shadow-sm"
              >
                <Inbox className="w-3.5 h-3.5 text-violet-600" />
                <span>Email Inbox</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRulesOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 text-xs font-bold transition shadow-sm"
              >
                <Zap className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  Teams &amp; Routing ({crmTeams.length}T •{" "}
                  {assignmentRules.filter((r) => r.isActive).length}R)
                </span>
              </button>
            </>
          )}

          <Link
            href="/admin/messages"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-xs font-bold transition shadow-sm"
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-500" />
            <span>Message History</span>
          </Link>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      {/* Live Clickable KPI Strip (4 Clean Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStageFilter(stageFilter === "new" ? "all" : "new")}
          className={`text-left bg-white dark:bg-slate-900 border p-3.5 rounded-2xl shadow-sm transition ${
            stageFilter === "new"
              ? "border-blue-500 ring-2 ring-blue-500/20"
              : "border-slate-200 dark:border-slate-800 hover:border-blue-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>New Enquiries</span>
            <Sparkles className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-blue-600">{kpis.newCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Click to filter untouched leads</div>
        </button>

        <button
          type="button"
          onClick={() => setStageFilter(stageFilter === "active" ? "all" : "active")}
          className={`text-left bg-white dark:bg-slate-900 border p-3.5 rounded-2xl shadow-sm transition ${
            stageFilter === "active"
              ? "border-indigo-500 ring-2 ring-indigo-500/20"
              : "border-slate-200 dark:border-slate-800 hover:border-indigo-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Active &amp; Test Drives</span>
            <CalendarCheck className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-indigo-600">{kpis.activeCount}</span>
            <span className="text-[11px] font-semibold text-indigo-500">
              ({kpis.testDriveCount} test drives)
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Contacted, booked &amp; negotiating</div>
        </button>

        <button
          type="button"
          onClick={() => setStageFilter(stageFilter === "won" ? "all" : "won")}
          className={`text-left bg-white dark:bg-slate-900 border p-3.5 rounded-2xl shadow-sm transition ${
            stageFilter === "won"
              ? "border-emerald-500 ring-2 ring-emerald-500/20"
              : "border-slate-200 dark:border-slate-800 hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Won / Sold</span>
            <Trophy className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-emerald-600">{kpis.wonCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Of {leads.length} total leads</div>
        </button>

        <button
          type="button"
          onClick={() => setStageFilter("all")}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-300 p-3.5 rounded-2xl shadow-sm transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Win Rate</span>
            <TrendingUp className="w-3.5 h-3.5 text-purple-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-purple-600">{kpis.winPct}%</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Click to show all leads</div>
        </button>
      </div>

      {/* Single Clean Filter & View Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-sm space-y-2.5">
        {isTeamMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOwnerFilter("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  ownerFilter === "all"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70"
                }`}
              >
                All Team ({ownershipCounts.all})
              </button>
              {currentUserId && (
                <button
                  type="button"
                  onClick={() => setOwnerFilter("mine")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    ownerFilter === "mine"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70"
                  }`}
                >
                  My Leads ({ownershipCounts.mine})
                </button>
              )}
              <button
                type="button"
                onClick={() => setOwnerFilter("unassigned")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  ownerFilter === "unassigned"
                    ? "bg-amber-600 text-white shadow-sm"
                    : ownershipCounts.unassigned > 0
                    ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 hover:bg-amber-100"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                }`}
              >
                Unassigned ({ownershipCounts.unassigned})
              </button>
            </div>

            {canManageRules && (
              <select
                aria-label="Filter by team member"
                value={
                  ownerFilter === "all" || ownerFilter === "mine" || ownerFilter === "unassigned"
                    ? ""
                    : ownerFilter
                }
                onChange={(e) => setOwnerFilter(e.target.value || "all")}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="">Inspect Rep Pipeline...</option>
                {staffMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({leads.filter((l) => l.assignedUserId === m.id).length})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Search buyer, phone, car, or offer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear lead search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <select
              aria-label="Filter by stage"
              value={stageFilter}
              onChange={(e) =>
                setStageFilter(e.target.value as "all" | "active" | LeadItem["stage"])
              }
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Stages ({leads.length})</option>
              <option value="active">Active Pipeline ({kpis.activeCount})</option>
              {STAGES.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label} ({leads.filter((l) => l.stage === st.key).length})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Sources</option>
              {sources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* List / Board / Contacts Switcher */}
        <div className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              viewMode === "list"
                ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("board")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              viewMode === "board"
                ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Board</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("contacts")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              viewMode === "contacts"
                ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <BookUser className="w-3.5 h-3.5" />
            <span>Contacts</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                viewMode === "contacts"
                  ? "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                  : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {allContacts.length}
            </span>
          </button>
        </div>
        </div>
      </div>

      {/* Contacts Directory View */}
      {viewMode === "contacts" ? (
        <ContactsDirectoryView
          contacts={filteredContacts}
          dealershipName={dealershipName}
          leadsById={leadsById}
          onOpenLead={(leadId) => setDetailLeadId(leadId)}
          onOpenSms={(lead) => setSmsLead(lead)}
        />
      ) : filteredLeads.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {leads.length === 0 ? "No buyer leads yet" : "No matching leads found"}
          </div>
          <p className="text-xs text-slate-500">
            {leads.length === 0
              ? "Website enquiries, test drive bookings, offers, and walk-in leads will appear here automatically."
              : "Try clearing your search or switching the stage filter."}
          </p>
        </div>
      ) : viewMode === "list" ? (
        /* ================= GROUPED BY STAGE SECTIONS ================= */
        <div className="space-y-4">
          {STAGES.map((stageMeta) => {
            const stageLeads = filteredLeads.filter((l) => l.stage === stageMeta.key);
            if (stageLeads.length === 0) return null;
            const isCollapsed = expandedStage !== stageMeta.key;

            return (
              <section
                key={stageMeta.key}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm"
              >
                <div className={`h-1 w-full ${stageMeta.topBar}`} />

                {/* Stage Section Header */}
                <button
                  type="button"
                  onClick={() => toggleStageSection(stageMeta.key)}
                  aria-expanded={!isCollapsed}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 border-b border-slate-100 dark:border-slate-800 transition text-left"
                >
                  <div className="flex items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                    <span className={`w-2.5 h-2.5 rounded-full ${stageMeta.topBar}`} />
                    <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      {stageMeta.label}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${stageMeta.badgeClass}`}
                    >
                      {stageLeads.length}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {isCollapsed ? "Click to expand" : "Click to collapse"}
                  </span>
                </button>

                {!isCollapsed && (
                  <>
                    {/* Mobile Cards (< md) */}
                    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                      {stageLeads.map((lead) => {
                        const assigneeName = lead.assignedUserId
                          ? staffNameById.get(lead.assignedUserId)
                          : undefined;
                        const sla = getLeadSlaBadge(lead.stage, lead.createdAt);
                        return (
                          <div key={lead.id} className="p-3.5 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                                  {getInitials(lead.name)}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                    {lead.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1.5">
                                    <Clock className="w-3 h-3" />
                                    <span>{formatRelativeTime(lead.createdAt)}</span>
                                    <span>•</span>
                                    <span>{lead.source}</span>
                                    {sla.label && (
                                      <span
                                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-bold ${
                                          sla.level === "critical"
                                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                        }`}
                                      >
                                        <AlertTriangle className="w-2.5 h-2.5" />
                                        {sla.label}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {lead.vehicleTitle && (
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                <Car className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{lead.vehicleTitle}</span>
                              </div>
                            )}

                            {lead.message && (
                              <p className="text-[11px] text-slate-500 line-clamp-2">{lead.message}</p>
                            )}

                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                              <a
                                href={`tel:${lead.phone}`}
                                className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300"
                              >
                                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{lead.phone}</span>
                              </a>
                              <span className="truncate">{lead.email}</span>
                            </div>

                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                              {isTeamMode && (
                                <div className="flex items-center justify-between gap-2">
                                  {assigneeName ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-900/50 truncate max-w-full">
                                      <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                        {getInitials(assigneeName)}
                                      </span>
                                      <span className="truncate">{assigneeName}</span>
                                    </span>
                                  ) : currentUserId ? (
                                    <button
                                      type="button"
                                      disabled={claimingLeadId === lead.id}
                                      onClick={() => void handleClaimLead(lead)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-100 text-[11px] font-bold transition"
                                    >
                                      <UserCheck className="w-3 h-3" />
                                      <span>{claimingLeadId === lead.id ? "Claiming..." : "Claim Lead"}</span>
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-400">
                                      Unassigned
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {renderQuickReplyButtons(lead)}
                                <button
                                  type="button"
                                  onClick={() => setDetailLeadId(lead.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-bold transition"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>View</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Compact Table (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50/50 dark:bg-slate-800/30 text-slate-400 text-[10px] uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                          <tr>
                            <th className="py-2 px-3 whitespace-nowrap">Buyer</th>
                            <th className="py-2 px-3 whitespace-nowrap">Vehicle &amp; Message</th>
                            <th className="py-2 px-3 whitespace-nowrap">Contact</th>
                            <th className="py-2 px-3 whitespace-nowrap">Source</th>
                            {isTeamMode && (
                              <th className="py-2 px-3 whitespace-nowrap">Assigned To</th>
                            )}
                            <th className="py-2 px-3 text-right whitespace-nowrap">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {stageLeads.map((lead) => {
                            const assigneeName = lead.assignedUserId
                              ? staffNameById.get(lead.assignedUserId)
                              : undefined;
                            const sla = getLeadSlaBadge(lead.stage, lead.createdAt);
                            return (
                              <tr
                                key={lead.id}
                                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                              >
                                <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                                      {getInitials(lead.name)}
                                    </div>
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => setDetailLeadId(lead.id)}
                                        className="font-bold text-slate-900 dark:text-slate-100 hover:text-blue-600 text-left"
                                      >
                                        {lead.name}
                                      </button>
                                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                                        <span>{formatRelativeTime(lead.createdAt)}</span>
                                        {sla.label && (
                                          <span
                                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-bold ${
                                              sla.level === "critical"
                                                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                            }`}
                                          >
                                            <AlertTriangle className="w-2.5 h-2.5" />
                                            {sla.label}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                <td className="py-2.5 px-3 align-middle max-w-[270px]">
                                  {lead.vehicleTitle ? (
                                    <div className="flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400 truncate">
                                      <Car className="w-3.5 h-3.5 shrink-0" />
                                      <span className="truncate">{lead.vehicleTitle}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 font-medium">General Enquiry</span>
                                  )}
                                  {lead.message && (
                                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                      {lead.message}
                                    </div>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                  <a
                                    href={`tel:${lead.phone}`}
                                    className="font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600 block"
                                  >
                                    {lead.phone}
                                  </a>
                                  <div className="text-[11px] text-slate-400 truncate max-w-[170px]">
                                    {lead.email || "—"}
                                  </div>
                                </td>

                                <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    {lead.source}
                                  </span>
                                </td>

                                {isTeamMode && (
                                  <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                    {assigneeName ? (
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-900/50">
                                        <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                          {getInitials(assigneeName)}
                                        </span>
                                        <span>{assigneeName}</span>
                                      </span>
                                    ) : currentUserId ? (
                                      <button
                                        type="button"
                                        disabled={claimingLeadId === lead.id}
                                        onClick={() => void handleClaimLead(lead)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-100 text-[11px] font-bold transition"
                                      >
                                        <UserCheck className="w-3 h-3" />
                                        <span>
                                          {claimingLeadId === lead.id ? "Claiming..." : "Claim"}
                                        </span>
                                      </button>
                                    ) : (
                                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-400">
                                        Unassigned
                                      </span>
                                    )}
                                  </td>
                                )}

                                <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    {renderQuickReplyButtons(lead)}
                                    <button
                                      type="button"
                                      onClick={() => setDetailLeadId(lead.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 dark:hover:bg-slate-800 text-[11px] font-semibold transition"
                                    >
                                      <Eye className="w-3 h-3 text-blue-500" />
                                      <span>View</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        /* ================= PIPELINE BOARD VIEW ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 pb-4">
          {KANBAN_STAGES.map((col) => {
            const columnLeads = filteredLeads.filter((l) => l.stage === col.key);

            return (
              <div
                key={col.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedLeadId) {
                    void handleStageChange(draggedLeadId, col.key);
                    setDraggedLeadId(null);
                  }
                }}
                className="flex flex-col bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden min-h-[140px] md:min-h-[320px]"
              >
                <div className={`h-1.5 w-full ${col.topBar}`} />
                <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800">
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    {col.label}
                  </span>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${col.badgeClass}`}>
                    {columnLeads.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2.5 flex-1">
                  {columnLeads.map((lead) => (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={() => setDraggedLeadId(lead.id)}
                      onDragEnd={() => setDraggedLeadId(null)}
                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-xl shadow-sm hover:shadow-md transition cursor-grab active:cursor-grabbing space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setDetailLeadId(lead.id)}
                            className="font-bold text-xs text-slate-900 dark:text-slate-100 hover:text-blue-600 truncate block text-left"
                          >
                            {lead.name}
                          </button>
                          <div className="text-[10px] text-slate-400">
                            {formatRelativeTime(lead.createdAt)} • {lead.source}
                          </div>
                        </div>
                      </div>

                      {lead.vehicleTitle && (
                        <div className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                          <Car className="w-3 h-3 shrink-0" />
                          <span className="truncate">{lead.vehicleTitle}</span>
                        </div>
                      )}

                      {lead.message && (
                        <p className="text-[11px] text-slate-500 line-clamp-2">{lead.message}</p>
                      )}

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {lead.phone}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {renderQuickReplyButtons(lead, true)}
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailLeadId(lead.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 text-[11px] font-semibold transition"
                          >
                            <Eye className="w-3 h-3 text-blue-500" />
                            <span>View</span>
                          </button>

                          <select
                            value={lead.stage}
                            onChange={(e) =>
                              handleStageChange(lead.id, e.target.value as LeadItem["stage"])
                            }
                            className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 max-w-[105px]"
                          >
                            {STAGES.map((s) => (
                              <option key={s.key} value={s.key}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clean 3-Tab Lead Detail Modal */}
      <LeadDetailModal
        lead={detailLead}
        dealershipId={dealershipId}
        dealershipName={dealershipName}
        staffMembers={staffMembers}
        stages={STAGES}
        onClose={() => setDetailLeadId(null)}
        onStageChange={(id, stage) => void handleStageChange(id, stage)}
        onAssigneeChange={(id, userId) =>
          setLeads((prev) =>
            prev.map((l) => (l.id === id ? { ...l, assignedUserId: userId } : l))
          )
        }
        onDeleteLead={(lead) => void handleDeleteLead(lead)}
        onOpenSms={(lead) => setSmsLead(lead)}
        onCreateDeal={(lead) => setDealLead(lead)}
      />

      {/* Quote / Deposit / Tax Invoice Modal */}
      <CreateDealModal
        isOpen={Boolean(dealLead)}
        onClose={() => setDealLead(null)}
        dealershipId={dealershipId}
        dealershipName={dealershipName}
        branding={branding}
        preselectedVehicle={matchedDealVehicle}
        prefillBuyer={
          dealLead
            ? {
                leadId: dealLead.id,
                name: dealLead.name,
                email: dealLead.email,
                phone: dealLead.phone,
              }
            : null
        }
      />

      {/* Add Walk-In / Phone Lead Modal (Linked to Live Inventory) */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateManualLead}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                Add Walk-In / Phone Lead
              </h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs">
                {addError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Buyer Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Liam Cooper"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Phone *</label>
                <input
                  type="tel"
                  required
                  placeholder="0412 345 678"
                  value={addPhone}
                  onChange={(e) => setAddPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Email (Optional)</label>
                <input
                  type="email"
                  placeholder="buyer@email.com"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Lead Source</label>
                <select
                  value={addSource}
                  onChange={(e) => setAddSource(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Walk-In">Walk-In</option>
                  <option value="Phone Call">Phone Call</option>
                  <option value="Facebook Marketplace">Facebook Marketplace</option>
                  <option value="Carsales">Carsales</option>
                  <option value="Referral">Referral</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-semibold mb-1">Vehicle of Interest (Live Yard Stock)</label>
              <select
                value={addVehicleId}
                onChange={(e) => {
                  setAddVehicleId(e.target.value);
                  if (e.target.value) setAddCustomVehicleTitle("");
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">General Enquiry / Other Car</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    #{v.stockNumber} — {v.year} {v.make} {v.model}
                  </option>
                ))}
              </select>
            </div>

            {!addVehicleId && (
              <div className="text-xs">
                <label className="block font-semibold mb-1">
                  Car of Interest (Optional — if not in yard stock)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 2022 Mazda CX-5 Touring AWD"
                  value={addCustomVehicleTitle}
                  onChange={(e) => setAddCustomVehicleTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            <div className="text-xs">
              <label className="block font-semibold mb-1">Notes (Optional)</label>
              <textarea
                rows={2}
                placeholder="Budget, trade-in details, or preferred inspection time..."
                value={addMessage}
                onChange={(e) => setAddMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none"
              />
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/70 rounded-xl px-3 py-2">
              <BookUser className="w-3.5 h-3.5 shrink-0" />
              <span>Automatically saved to your CRM Contacts list with vehicle interest.</span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {addSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Lead</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Two-Way SMS Modal */}
      <LeadSmsModal
        lead={smsLead}
        dealershipName={dealershipName}
        isOpen={Boolean(smsLead)}
        onClose={() => setSmsLead(null)}
      />

      {/* CRM Auto-Assignment Rules Modal */}
      <LeadAssignmentRulesModal
        isOpen={isRulesOpen}
        onClose={() => setIsRulesOpen(false)}
        dealershipId={dealershipId}
        staffMembers={staffMembers}
        rules={assignmentRules}
        onRulesChange={setAssignmentRules}
        teams={crmTeams}
        onTeamsChange={setCrmTeams}
      />

      {/* Multi-Tenant Inbound Email & Custom Domain Setup Modal */}
      <InboundEmailSetupModal
        isOpen={isEmailSetupOpen}
        onClose={() => setIsEmailSetupOpen(false)}
        dealershipName={dealershipName}
        dealershipSlug={dealershipSlug}
        primaryDomain={primaryDomain}
        platformInboundDomain={platformInboundDomain}
      />
    </div>
  );
}
