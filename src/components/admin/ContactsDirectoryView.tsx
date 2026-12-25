"use client";

import React from "react";
import {
  Phone,
  Mail,
  Car,
  MessageSquare,
  Eye,
  Download,
  BookUser,
  Clock,
  Sparkles,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import type { LeadItem } from "@/components/admin/LeadsKanban";
import {
  buildContactsCsv,
  type CrmContact,
} from "@/lib/crm/contacts";
import {
  buildLeadEmailReplyHref,
  buildLeadWhatsAppReplyUrl,
  hasLeadPhone,
} from "@/lib/crm/workflow";

const STAGE_META: Record<
  LeadItem["stage"],
  { label: string; dotClass: string; badgeClass: string }
> = {
  new: {
    label: "New",
    dotClass: "bg-blue-500",
    badgeClass: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  },
  contacted: {
    label: "Contacted",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  test_drive_booked: {
    label: "Test Drive",
    dotClass: "bg-indigo-500",
    badgeClass: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  negotiating: {
    label: "Negotiating",
    dotClass: "bg-purple-500",
    badgeClass: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
  },
  won: {
    label: "Won / Sold",
    dotClass: "bg-emerald-500",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  lost: {
    label: "Lost",
    dotClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return isoDate;
  const diffMins = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-AU", { day: "2-digit", month: "short" });
}

interface ContactsDirectoryViewProps {
  contacts: CrmContact[];
  dealershipName?: string;
  leadsById: Map<string, LeadItem>;
  onOpenLead: (leadId: string) => void;
  onOpenSms: (lead: LeadItem) => void;
}

export function ContactsDirectoryView({
  contacts,
  dealershipName,
  leadsById,
  onOpenLead,
  onOpenSms,
}: ContactsDirectoryViewProps) {
  const withCarInterestCount = contacts.filter((c) => c.interests.length > 0).length;
  const repeatContactsCount = contacts.filter((c) => c.leadCount > 1).length;

  const handleExportCsv = () => {
    const csv = buildContactsCsv(contacts);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `crm-contacts-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderQuickActions = (contact: CrmContact) => {
    const primaryLead = contact.latestLeadId ? leadsById.get(contact.latestLeadId) : undefined;
    const phoneReady = hasLeadPhone(contact.phone);
    const primaryCarTitle = contact.interests[0]?.vehicleTitle;
    const waUrl = buildLeadWhatsAppReplyUrl({
      name: contact.name,
      phone: contact.phone,
      vehicleTitle: primaryCarTitle,
      dealershipName,
    });
    const emailHref = buildLeadEmailReplyHref({
      name: contact.name,
      email: contact.email,
      vehicleTitle: primaryCarTitle,
      dealershipName,
    });

    return (
      <div className="inline-flex items-center gap-1">
        {phoneReady && primaryLead ? (
          <button
            type="button"
            onClick={() => onOpenSms(primaryLead)}
            title={`Send SMS to ${contact.name}`}
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/80 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span
            title="No phone number"
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 opacity-35 cursor-not-allowed"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </span>
        )}

        {waUrl ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={`WhatsApp ${contact.name}`}
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 transition"
          >
            <WhatsAppIcon className="w-3.5 h-3.5" />
          </a>
        ) : (
          <span
            title="No WhatsApp phone"
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 opacity-35 cursor-not-allowed"
          >
            <WhatsAppIcon className="w-3.5 h-3.5" />
          </span>
        )}

        {emailHref ? (
          <a
            href={emailHref}
            title={`Email ${contact.name}`}
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-violet-200 dark:border-violet-800/80 bg-violet-50/80 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 hover:bg-violet-100 transition"
          >
            <Mail className="w-3.5 h-3.5" />
          </a>
        ) : (
          <span
            title="No email address"
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 opacity-35 cursor-not-allowed"
          >
            <Mail className="w-3.5 h-3.5" />
          </span>
        )}

        {primaryLead && (
          <button
            type="button"
            onClick={() => onOpenLead(primaryLead.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-700 dark:text-slate-200 text-[11px] font-bold transition"
          >
            <Eye className="w-3 h-3" />
            <span>View</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
      {/* Contacts Header Strip */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70 dark:bg-slate-800/40">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100">
            <BookUser className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Auto-Saved Contacts ({contacts.length})</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70">
            <Car className="w-3 h-3" />
            {withCarInterestCount} with vehicle interest
          </span>
          {repeatContactsCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/70">
              <Sparkles className="w-3 h-3" />
              {repeatContactsCount} repeat enquiries
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={contacts.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" />
          <span>Export CSV</span>
        </button>
      </div>

      {contacts.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500">
          No contacts match your current search. Every inbound buyer lead and manual phone/walk-in lead is automatically saved here.
        </div>
      ) : (
        <>
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {contacts.map((contact) => {
              const stageMeta = contact.latestStage
                ? STAGE_META[contact.latestStage]
                : null;
              return (
                <div key={contact.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                        {getInitials(contact.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {contact.name}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatRelativeTime(contact.latestActivityAt)}</span>
                          <span>•</span>
                          <span>
                            {contact.leadCount} {contact.leadCount === 1 ? "lead" : "leads"}
                          </span>
                        </div>
                      </div>
                    </div>
                    {stageMeta && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${stageMeta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${stageMeta.dotClass}`} />
                        {stageMeta.label}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {contact.phone && (
                      <a href={`tel:${contact.phone}`} className="inline-flex items-center gap-1 hover:text-blue-600">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {contact.phone}
                      </a>
                    )}
                    {contact.email && (
                      <a href={`mailto:${contact.email}`} className="inline-flex items-center gap-1 hover:text-blue-600 truncate max-w-[220px]">
                        <Mail className="w-3 h-3 text-slate-400" />
                        {contact.email}
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {contact.interests.length > 0 ? (
                      contact.interests.map((interest) => {
                        const st = STAGE_META[interest.stage] || STAGE_META.new;
                        return (
                          <button
                            key={interest.leadId}
                            type="button"
                            onClick={() => onOpenLead(interest.leadId)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800/80 text-blue-700 dark:text-blue-300 text-[11px] font-semibold"
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                            <Car className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[200px]">
                              {interest.vehicleTitle}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">General Enquiry</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div className="flex flex-wrap gap-1">
                      {contact.sources.map((src) => (
                        <span
                          key={src}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold"
                        >
                          {src}
                        </span>
                      ))}
                    </div>
                    {renderQuickActions(contact)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Contact</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Phone &amp; Email</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Vehicle(s) of Interest</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Source</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {contacts.map((contact) => {
                  const stageMeta = contact.latestStage
                    ? STAGE_META[contact.latestStage]
                    : null;
                  return (
                    <tr
                      key={contact.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                    >
                      {/* Contact Name & Last Activity */}
                      <td className="py-3 px-3.5 align-middle">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                            {getInitials(contact.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[180px]">
                              {contact.name}
                            </div>
                            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{formatRelativeTime(contact.latestActivityAt)}</span>
                              <span>•</span>
                              <span>
                                {contact.leadCount}{" "}
                                {contact.leadCount === 1 ? "lead" : "leads"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Phone & Email */}
                      <td className="py-3 px-3 align-middle whitespace-nowrap">
                        <div className="space-y-0.5 text-[11.5px]">
                          {contact.phone ? (
                            <a
                              href={`tel:${contact.phone}`}
                              className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600"
                            >
                              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{contact.phone}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400 text-[11px]">No phone</span>
                          )}
                          {contact.email ? (
                            <a
                              href={`mailto:${contact.email}`}
                              className="flex items-center gap-1.5 text-slate-500 hover:text-blue-600 truncate max-w-[210px]"
                            >
                              <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{contact.email}</span>
                            </a>
                          ) : (
                            <span className="text-[10.5px] text-slate-400">—</span>
                          )}
                        </div>
                      </td>

                      {/* Vehicle(s) of Interest */}
                      <td className="py-3 px-3 align-middle">
                        {contact.interests.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 max-w-[290px]">
                            {contact.interests.map((interest) => {
                              const st = STAGE_META[interest.stage] || STAGE_META.new;
                              return (
                                <button
                                  key={interest.leadId}
                                  type="button"
                                  onClick={() => onOpenLead(interest.leadId)}
                                  title={`Open lead for ${interest.vehicleTitle} (${st.label})`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200/80 dark:border-blue-800/80 text-blue-700 dark:text-blue-300 text-[11px] font-semibold transition"
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dotClass}`}
                                  />
                                  <Car className="w-3 h-3 shrink-0" />
                                  <span className="truncate max-w-[190px]">
                                    {interest.vehicleTitle}
                                  </span>
                                  {interest.vehicleStockNumber && (
                                    <span className="text-[10px] font-mono opacity-75 shrink-0">
                                      #{interest.vehicleStockNumber}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            General Enquiry
                          </span>
                        )}
                      </td>

                      {/* Sources */}
                      <td className="py-3 px-3 align-middle">
                        <div className="flex flex-wrap gap-1 max-w-[160px]">
                          {contact.sources.length > 0 ? (
                            contact.sources.map((src) => (
                              <span
                                key={src}
                                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px] font-semibold whitespace-nowrap"
                              >
                                {src}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400">Saved Contact</span>
                          )}
                        </div>
                      </td>

                      {/* Latest Stage */}
                      <td className="py-3 px-3 align-middle text-center whitespace-nowrap">
                        {stageMeta ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${stageMeta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${stageMeta.dotClass}`} />
                            <span>{stageMeta.label}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Contact</span>
                        )}
                      </td>

                      {/* Quick Actions */}
                      <td className="py-3 px-3.5 align-middle text-right whitespace-nowrap">
                        {renderQuickActions(contact)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
