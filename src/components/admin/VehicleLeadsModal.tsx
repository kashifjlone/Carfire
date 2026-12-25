"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  X,
  MessageSquare,
  BadgeDollarSign,
  Handshake,
  Phone,
  Mail,
  Clock,
  ExternalLink,
  UserCheck,
  Car,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import type { Vehicle } from "@/lib/types/inventory";
import type { LeadItem, StaffOption } from "@/components/admin/LeadsKanban";
import {
  filterClassifiedLeads,
  INQUIRY_TYPE_META,
  LEAD_STAGE_META,
  type VehicleLeadModalFilter,
  type VehicleLeadsSummary,
} from "@/lib/inventory/vehicle-leads";
import { formatAud } from "@/lib/utils";

interface VehicleLeadsModalProps {
  vehicle: Vehicle | null;
  summary: VehicleLeadsSummary | null;
  staffMembers?: StaffOption[];
  onClose: () => void;
  onSelectLead: (lead: LeadItem) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatLeadTime(value: string): string {
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return value;
  const diffMins = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function VehicleLeadsModal({
  vehicle,
  summary,
  staffMembers = [],
  onClose,
  onSelectLead,
}: VehicleLeadsModalProps) {
  const [activeFilter, setActiveFilter] = useState<VehicleLeadModalFilter>("all");

  useEffect(() => {
    setActiveFilter("all");
  }, [vehicle?.id]);

  const staffNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of staffMembers) map.set(s.id, s.name);
    return map;
  }, [staffMembers]);

  if (!vehicle || !summary) return null;

  const otherCount =
    summary.testDrives + summary.tradeIns + summary.financeEnquiries;
  const filteredItems = filterClassifiedLeads(summary.items, activeFilter);

  const filterTabs: Array<{
    id: VehicleLeadModalFilter;
    label: string;
    count: number;
    accentClass: string;
  }> = [
    {
      id: "all",
      label: "All Leads",
      count: summary.total,
      accentClass: "bg-slate-900 text-white dark:bg-white dark:text-slate-900",
    },
    {
      id: "general_enquiry",
      label: "General Enquiries",
      count: summary.generalEnquiries,
      accentClass: "bg-sky-600 text-white",
    },
    {
      id: "offer",
      label: "Offers",
      count: summary.offers,
      accentClass: "bg-emerald-600 text-white",
    },
    {
      id: "negotiating",
      label: "Negotiating",
      count: summary.negotiating,
      accentClass: "bg-purple-600 text-white",
    },
    ...(otherCount > 0
      ? [
          {
            id: "other" as const,
            label: "Test Drive / Trade-In / Finance",
            count: otherCount,
            accentClass: "bg-indigo-600 text-white",
          },
        ]
      : []),
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-leads-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-3xl w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3.5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Car className="w-4 h-4" />
              </span>
              <h3
                id="vehicle-leads-modal-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate"
              >
                Leads Received — {vehicle.year} {vehicle.make} {vehicle.model}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                {summary.total} {summary.total === 1 ? "Lead" : "Leads"}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                Stock #{vehicle.stock_number}
              </span>
              <span>•</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {formatAud(vehicle.total_price_cents)} Drive Away
              </span>
              {vehicle.variant && (
                <>
                  <span>•</span>
                  <span className="truncate">{vehicle.variant}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close vehicle leads"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Highlight Banner for Active Negotiations & Buyer Offers */}
        {(summary.negotiating > 0 || summary.offers > 0) && (
          <div className="px-4 sm:px-6 py-2.5 bg-gradient-to-r from-purple-50 via-emerald-50/70 to-blue-50/60 dark:from-purple-950/35 dark:via-emerald-950/25 dark:to-blue-950/30 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
            {summary.negotiating > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200">
                <Handshake className="w-3 h-3" />
                {summary.negotiating} active{" "}
                {summary.negotiating === 1 ? "negotiation" : "negotiations"}
              </span>
            )}
            {summary.offers > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                <BadgeDollarSign className="w-3 h-3" />
                {summary.offers} {summary.offers === 1 ? "offer" : "offers"} received
                {summary.highestOffer
                  ? ` (Highest: ${summary.highestOffer.formatted})`
                  : ""}
              </span>
            )}
          </div>
        )}

        {/* Filter Pills */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 shrink-0 bg-slate-50/60 dark:bg-slate-900/60">
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                  isActive
                    ? `${tab.accentClass} border-transparent shadow-xs`
                    : "bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                    isActive
                      ? "bg-white/20 text-current"
                      : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Leads List */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No leads match this filter for this vehicle.
            </div>
          ) : (
            filteredItems.map((item) => {
              const { lead } = item;
              const stageMeta = LEAD_STAGE_META[lead.stage] || LEAD_STAGE_META.new;
              const typeMeta = INQUIRY_TYPE_META[item.inquiryType];
              const assigneeName = lead.assignedUserId
                ? staffNameById.get(lead.assignedUserId)
                : undefined;

              return (
                <div
                  key={lead.id}
                  className={`rounded-2xl border p-3.5 sm:p-4 transition ${
                    item.isNegotiating
                      ? "border-purple-200 dark:border-purple-800/80 bg-purple-50/30 dark:bg-purple-950/15"
                      : item.hasOffer
                        ? "border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/30 dark:bg-emerald-950/15"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                        {getInitials(lead.name)}
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                            {lead.name}
                          </span>

                          {/* Inquiry Type Badge */}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${typeMeta.badgeClass}`}
                          >
                            {item.inquiryType === "offer" ? (
                              <BadgeDollarSign className="w-3 h-3" />
                            ) : (
                              <MessageSquare className="w-3 h-3" />
                            )}
                            <span>{item.inquiryTypeLabel}</span>
                          </span>

                          {/* Pipeline Stage Badge */}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${stageMeta.badgeClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${stageMeta.dotClass}`}
                            />
                            <span>
                              {item.isNegotiating ? "Negotiating" : stageMeta.label}
                            </span>
                          </span>

                          {/* Offer Price Callout */}
                          {item.offer && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-emerald-600 text-white shadow-xs">
                              Offer: {item.offer.formatted}
                            </span>
                          )}
                        </div>

                        {/* Contact & Meta */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {formatLeadTime(lead.createdAt)}
                          </span>
                          <span>Source: {lead.source}</span>
                          {lead.phone && (
                            <a
                              href={`tel:${lead.phone}`}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-600"
                            >
                              <Phone className="w-3 h-3 text-slate-400" />
                              {lead.phone}
                            </a>
                          )}
                          {lead.email && (
                            <a
                              href={`mailto:${lead.email}`}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-600 truncate max-w-[200px]"
                            >
                              <Mail className="w-3 h-3 text-slate-400" />
                              {lead.email}
                            </a>
                          )}
                          {assigneeName && (
                            <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                              <UserCheck className="w-3 h-3" />
                              {assigneeName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectLead(lead)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shrink-0 self-start"
                    >
                      <span>View &amp; Reply</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Enquiry / Offer Message */}
                  {lead.message && (
                    <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {lead.message}
                    </div>
                  )}

                  {/* Latest Negotiation / Follow-up Note */}
                  {lead.latestNote && lead.latestNote !== lead.message && (
                    <div className="mt-2 p-2.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/35 border border-purple-200/70 dark:border-purple-800/70 text-xs text-purple-900 dark:text-purple-100 leading-relaxed">
                      <span className="font-bold uppercase text-[10px] tracking-wider text-purple-700 dark:text-purple-300 mr-1.5">
                        Latest Note:
                      </span>
                      {lead.latestNote}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/50 dark:bg-slate-900">
          <Link
            href="/admin/leads"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
          >
            <span>Open Full Leads &amp; CRM</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
