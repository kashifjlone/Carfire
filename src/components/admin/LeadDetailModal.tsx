"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Phone,
  Mail,
  MessageSquare,
  Car,
  Calendar,
  Camera,
  Lock,
  MessageCircle,
  CheckCircle2,
  Send,
  History,
  PhoneCall,
  Loader2,
  Receipt,
} from "lucide-react";
import type { LeadItem } from "@/components/admin/LeadsKanban";
import {
  addLeadNoteAction,
  getLeadActivitiesAction,
  type LeadActivityEntry,
} from "@/lib/crm/actions";

interface LeadDetailModalProps {
  lead: LeadItem | null;
  dealershipId: string;
  stages: Array<{
    key: LeadItem["stage"];
    label: string;
    badgeClass: string;
  }>;
  onClose: () => void;
  onStageChange: (leadId: string, stage: LeadItem["stage"]) => void;
  onOpenSms: (lead: LeadItem) => void;
  onCreateDeal?: (lead: LeadItem) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatAuWhatsAppHref(phone: string, lead: LeadItem): string {
  const digits = phone.replace(/[^0-9]/g, "");
  const intl = digits.startsWith("0") ? `61${digits.slice(1)}` : digits;
  const text = lead.vehicleTitle
    ? `Hi ${lead.name}, thanks for your enquiry on the ${lead.vehicleTitle}. How can we help?`
    : `Hi ${lead.name}, thanks for contacting our dealership team. How can we help?`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

/**
 * Responsive detail modal for inspecting a CRM lead, advancing its stage,
 * and triggering Call / WhatsApp / SMS / Email actions.
 */
export function LeadDetailModal({
  lead,
  dealershipId,
  stages,
  onClose,
  onStageChange,
  onOpenSms,
  onCreateDeal,
}: LeadDetailModalProps) {
  const [activities, setActivities] = useState<LeadActivityEntry[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setNoteText("");
    setLoadingActivities(true);
    getLeadActivitiesAction({ dealershipId, leadId: lead.id }).then((res) => {
      setLoadingActivities(false);
      if (res.success) {
        setActivities(res.activities);
      }
    });
  }, [lead, dealershipId]);

  if (!lead) return null;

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

  const activeStage = stages.find((s) => s.key === lead.stage);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-detail-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm">
              {getInitials(lead.name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="lead-detail-title"
                  className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate"
                >
                  {lead.name}
                </h3>
                {activeStage && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activeStage.badgeClass}`}
                  >
                    {activeStage.label}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {lead.source}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Received{" "}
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
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close lead details"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs">
          {/* Quick Contact Action Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <a
              href={`tel:${lead.phone}`}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white font-bold transition"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call Buyer</span>
            </a>

            <a
              href={formatAuWhatsAppHref(lead.phone, lead)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSms(lead);
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Send SMS</span>
            </button>

            <a
              href={`mailto:${lead.email}?subject=${encodeURIComponent(
                lead.vehicleTitle ? `Re: ${lead.vehicleTitle}` : "Your Vehicle Enquiry"
              )}`}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 font-bold transition"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email</span>
            </a>
          </div>

          {/* Contact & Vehicle Info Rows */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-y sm:divide-y-0 divide-slate-100 dark:divide-slate-800">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-400 font-medium">Phone</span>
                <a
                  href={`tel:${lead.phone}`}
                  className="font-bold text-slate-800 dark:text-slate-200 hover:underline"
                >
                  {lead.phone}
                </a>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-400 font-medium shrink-0">Email</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {lead.email}
                </span>
              </div>
            </div>

            {lead.vehicleTitle && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-slate-400 font-medium shrink-0">Vehicle of Interest</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-blue-600 dark:text-blue-400">
                  <Car className="w-3.5 h-3.5 shrink-0" />
                  <span>{lead.vehicleTitle}</span>
                </span>
              </div>
            )}
          </div>

          {/* Enquiry Message */}
          {lead.message && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
              <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-1">
                Buyer Message / Enquiry Notes
              </div>
              <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {lead.message}
              </p>
            </div>
          )}

          {/* Pipeline Stage Stepper */}
          <div>
            <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-2">
              Pipeline Stage (Click to Update)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {stages.map((s) => {
                const isSelected = lead.stage === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => onStageChange(lead.id, s.key)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left font-bold transition ${
                      isSelected
                        ? "border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/30"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                    }`}
                  >
                    <span>{s.label}</span>
                    {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sales Follow-Up Notes & Activity Timeline */}
          <div className="space-y-3 pt-1">
            <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Sales Follow-Up &amp; Activity Log</span>
            </div>

            <div className="space-y-2">
              <textarea
                rows={2}
                placeholder="Add internal note (e.g. Called buyer, booked test drive for Saturday 11am)..."
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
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

            {loadingActivities ? (
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading activity history...</span>
              </div>
            ) : activities.length > 0 ? (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {activities.map((act) => {
                  const summary =
                    typeof act.details.note === "string"
                      ? act.details.note
                      : typeof act.details.stage === "string"
                      ? `Stage updated to ${act.details.stage.replace(/_/g, " ")}`
                      : act.activityType.replace(/_/g, " ");
                  return (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-[11px]"
                    >
                      <div className="min-w-0">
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
            ) : null}
          </div>

          {/* Trade-In Photos */}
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
              <div className="grid grid-cols-4 gap-2">
                {lead.tradeInPhotos.map((p) => (
                  <div
                    key={p.slot}
                    title={`${p.slot.toUpperCase()} (${p.key})`}
                    className="aspect-square rounded-lg bg-slate-200 dark:bg-slate-700 overflow-hidden relative flex items-center justify-center border border-slate-300 dark:border-slate-600"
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
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {onCreateDeal ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onCreateDeal(lead);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Create Quote / Tax Invoice</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
