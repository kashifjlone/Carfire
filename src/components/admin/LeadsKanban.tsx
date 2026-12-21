"use client";

import React, { useMemo, useState } from "react";
import {
  Phone,
  Mail,
  Car,
  Camera,
  Lock,
  Search,
  X,
  LayoutGrid,
  List,
  Eye,
  Clock,
  Plus,
  Loader2,
} from "lucide-react";
import { createManualLeadAction, updateLeadStageAction } from "@/lib/crm/actions";
import { LeadSmsModal } from "@/components/admin/LeadSmsModal";
import { LeadDetailModal } from "@/components/admin/LeadDetailModal";
import { CreateDealModal } from "@/components/admin/CreateDealModal";

export interface TradeInPhotoAttachment {
  slot: "front" | "rear" | "interior" | "odometer";
  key: string;
  previewUrl?: string;
}

export interface LeadItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  vehicleTitle?: string;
  source: string;
  stage: "new" | "contacted" | "test_drive_booked" | "negotiating" | "won" | "lost";
  createdAt: string;
  message?: string;
  tradeInPhotos?: TradeInPhotoAttachment[];
}

const STAGES: Array<{
  key: LeadItem["stage"];
  label: string;
  topBar: string;
  badgeClass: string;
}> = [
  {
    key: "new",
    label: "New Enquiries",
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
    label: "Lost / Closed",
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

export function LeadsKanban({
  initialLeads,
  dealershipId,
}: {
  initialLeads: LeadItem[];
  dealershipId: string;
}) {
  const [leads, setLeads] = useState<LeadItem[]>(initialLeads);
  const [viewMode, setViewMode] = useState<"list" | "board">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<"all" | LeadItem["stage"]>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name">("newest");
  const [smsLead, setSmsLead] = useState<LeadItem | null>(null);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [dealLead, setDealLead] = useState<LeadItem | null>(null);
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addPhone, setAddPhone] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addSource, setAddSource] = useState("Walk-In");
  const [addVehicle, setAddVehicle] = useState("");
  const [addMessage, setAddMessage] = useState("");
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const sources = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.source) set.add(l.source);
    }
    return Array.from(set);
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = leads.filter((l) => {
      if (stageFilter !== "all" && l.stage !== stageFilter) return false;
      if (sourceFilter !== "all" && l.source !== sourceFilter) return false;
      if (q) {
        const hay = `${l.name} ${l.phone} ${l.email} ${l.vehicleTitle || ""} ${l.message || ""} ${l.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "name") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === "oldest") {
      return [...list].sort((a, b) => {
        const ta = new Date(a.createdAt).getTime();
        const tb = new Date(b.createdAt).getTime();
        return (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb);
      });
    }
    return list;
  }, [leads, searchQuery, stageFilter, sourceFilter, sortBy]);

  const handleCreateManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setAddSaving(true);
    const res = await createManualLeadAction({
      dealershipId,
      name: addName,
      phone: addPhone,
      email: addEmail,
      source: addSource,
      vehicleTitle: addVehicle,
      message: addMessage,
    });
    setAddSaving(false);
    if (!res.success || !res.lead) {
      setAddError(res.error || "Failed to add lead.");
      return;
    }
    setLeads((prev) => [res.lead!, ...prev]);
    setAddName("");
    setAddPhone("");
    setAddEmail("");
    setAddVehicle("");
    setAddMessage("");
    setIsAddOpen(false);
  };

  const detailLead = detailLeadId ? leads.find((l) => l.id === detailLeadId) ?? null : null;

  const handleStageChange = async (leadId: string, newStage: LeadItem["stage"]) => {
    const prevLead = leads.find((l) => l.id === leadId);
    if (!prevLead || prevLead.stage === newStage) return;

    // Optimistic UI update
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
    }
  };

  return (
    <div className="space-y-4">
      {/* CRM Command Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search + Source Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                placeholder="Search buyer, phone, email, or vehicle..."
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

            <select
              aria-label="Filter by lead source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Sources ({leads.length})</option>
              {sources.map((src) => (
                <option key={src} value={src}>
                  {src.toUpperCase()}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort leads"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "name")}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Buyer Name (A–Z)</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Lead</span>
            </button>

            {/* View Mode Switcher */}
            <div className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  viewMode === "list"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("board")}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  viewMode === "board"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Pipeline Board</span>
              </button>
            </div>
          </div>
        </div>

        {/* Stage Filter Pills (Swipeable on mobile, wrapped on desktop) */}
        {viewMode === "list" && (
          <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap">
            <button
              type="button"
              onClick={() => setStageFilter("all")}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                stageFilter === "all"
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              All ({leads.length})
            </button>
            {STAGES.map((st) => {
              const count = leads.filter((l) => l.stage === st.key).length;
              const isSelected = stageFilter === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStageFilter(st.key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                  }`}
                >
                  {st.label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Empty State */}
      {filteredLeads.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
            No matching leads found
          </div>
          <p className="text-xs text-slate-500">
            Try clearing your search or switching the stage/source filter.
          </p>
        </div>
      ) : viewMode === "list" ? (
        /* ================= LIST VIEW (Responsive Cards + Compact Table) ================= */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLeads.map((lead) => {
              const stageMeta = STAGES.find((s) => s.key === lead.stage);
              return (
                <div key={lead.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                        {getInitials(lead.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {lead.name}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <Clock className="w-3 h-3" />
                          <span>{formatRelativeTime(lead.createdAt)}</span>
                          <span>•</span>
                          <span className="uppercase font-semibold">{lead.source}</span>
                        </div>
                      </div>
                    </div>

                    {stageMeta && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${stageMeta.badgeClass}`}
                      >
                        {stageMeta.label}
                      </span>
                    )}
                  </div>

                  {lead.vehicleTitle && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      <Car className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{lead.vehicleTitle}</span>
                    </div>
                  )}

                  {lead.message && (
                    <p className="text-[11px] text-slate-500 line-clamp-2 italic">
                      &ldquo;{lead.message}&rdquo;
                    </p>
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

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <select
                      aria-label={`Stage for ${lead.name}`}
                      value={lead.stage}
                      onChange={(e) =>
                        handleStageChange(lead.id, e.target.value as LeadItem["stage"])
                      }
                      className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      {STAGES.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setDetailLeadId(lead.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-bold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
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
                  <th className="py-2.5 px-3 whitespace-nowrap">Buyer</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Vehicle &amp; Enquiry</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Contact</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Source</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Stage</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                  >
                    {/* Buyer */}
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
                          <div className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{formatRelativeTime(lead.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Vehicle & Message */}
                    <td className="py-2.5 px-3 align-middle max-w-[260px]">
                      {lead.vehicleTitle ? (
                        <div className="flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400 truncate">
                          <Car className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{lead.vehicleTitle}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">General Enquiry</span>
                      )}
                      {lead.message && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {lead.message}
                        </div>
                      )}
                    </td>

                    {/* Contact */}
                    <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                      <a
                        href={`tel:${lead.phone}`}
                        className="font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600 block"
                      >
                        {lead.phone}
                      </a>
                      <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                        {lead.email}
                      </div>
                    </td>

                    {/* Source */}
                    <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {lead.source}
                      </span>
                    </td>

                    {/* Stage Selector */}
                    <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                      <select
                        aria-label={`Stage for ${lead.name}`}
                        value={lead.stage}
                        onChange={(e) =>
                          handleStageChange(lead.id, e.target.value as LeadItem["stage"])
                        }
                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                      >
                        {STAGES.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailLeadId(lead.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 dark:hover:bg-slate-800 text-[11px] font-semibold transition"
                      >
                        <Eye className="w-3 h-3 text-blue-500" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ================= PIPELINE KANBAN VIEW ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5 pb-4">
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
                className="flex flex-col bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden min-h-[140px] md:min-h-[340px]"
              >
                <div className={`h-1.5 w-full ${col.topBar}`} />

                {/* Column Header */}
                <div className="flex items-center justify-between px-3.5 py-3 border-b border-slate-200/80 dark:border-slate-800">
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    {col.label}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${col.badgeClass}`}
                  >
                    {columnLeads.length}
                  </span>
                </div>

                {/* Cards List */}
                <div className="p-3 space-y-2.5 flex-1">
                  {columnLeads.map((lead) => (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={() => setDraggedLeadId(lead.id)}
                      onDragEnd={() => setDraggedLeadId(null)}
                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl shadow-sm hover:shadow-md transition cursor-grab active:cursor-grabbing space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                            {getInitials(lead.name)}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setDetailLeadId(lead.id)}
                              className="font-bold text-xs text-slate-900 dark:text-slate-100 hover:text-blue-600 truncate block text-left"
                            >
                              {lead.name}
                            </button>
                            <div className="text-[10px] text-slate-400">
                              {formatRelativeTime(lead.createdAt)}
                            </div>
                          </div>
                        </div>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 uppercase shrink-0">
                          {lead.source}
                        </span>
                      </div>

                      {lead.vehicleTitle && (
                        <div className="flex items-center gap-1.5 text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                          <Car className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{lead.vehicleTitle}</span>
                        </div>
                      )}

                      <div className="space-y-1 text-[11px] text-slate-500">
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <a
                            href={`tel:${lead.phone}`}
                            className="hover:underline font-medium text-slate-700 dark:text-slate-300"
                          >
                            {lead.phone}
                          </a>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{lead.email}</span>
                        </div>
                      </div>

                      {lead.message && (
                        <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 text-[11px] text-slate-600 dark:text-slate-400 italic line-clamp-2">
                          &ldquo;{lead.message}&rdquo;
                        </div>
                      )}

                      {lead.tradeInPhotos && lead.tradeInPhotos.length > 0 && (
                        <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            <span className="inline-flex items-center gap-1">
                              <Camera className="w-3 h-3 text-blue-600" />
                              <span>{lead.tradeInPhotos.length} Photo(s)</span>
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-emerald-600">
                              <Lock className="w-2.5 h-2.5" />
                              R2
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {lead.tradeInPhotos.map((p) => (
                              <div
                                key={p.slot}
                                title={`${p.slot.toUpperCase()} (${p.key})`}
                                className="aspect-square rounded bg-slate-200 dark:bg-slate-700 overflow-hidden flex items-center justify-center"
                              >
                                {p.previewUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={p.previewUrl}
                                    alt={`Trade-in ${p.slot}`}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-[8px] font-bold uppercase text-slate-500">
                                    {p.slot}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Quick Actions + Stage */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailLeadId(lead.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 dark:hover:bg-slate-700 text-[11px] font-semibold transition"
                        >
                          <Eye className="w-3 h-3 text-blue-500" />
                          <span>View</span>
                        </button>

                        <select
                          value={lead.stage}
                          onChange={(e) =>
                            handleStageChange(lead.id, e.target.value as LeadItem["stage"])
                          }
                          className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 max-w-[115px]"
                        >
                          {STAGES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lead Detail Modal */}
      <LeadDetailModal
        lead={detailLead}
        dealershipId={dealershipId}
        stages={STAGES}
        onClose={() => setDetailLeadId(null)}
        onStageChange={(id, stage) => void handleStageChange(id, stage)}
        onOpenSms={(lead) => setSmsLead(lead)}
        onCreateDeal={(lead) => setDealLead(lead)}
      />

      {/* Quote / Deposit / Tax Invoice Modal from CRM Lead */}
      <CreateDealModal
        isOpen={Boolean(dealLead)}
        onClose={() => setDealLead(null)}
        dealershipId={dealershipId}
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

      {/* Add Walk-In / Phone Lead Modal */}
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
              <label className="block font-semibold mb-1">Vehicle of Interest (Optional)</label>
              <input
                type="text"
                placeholder="e.g. 2022 Toyota Hilux SR5"
                value={addVehicle}
                onChange={(e) => setAddVehicle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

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
        isOpen={Boolean(smsLead)}
        onClose={() => setSmsLead(null)}
      />
    </div>
  );
}
