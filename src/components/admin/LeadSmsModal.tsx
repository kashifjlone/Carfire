"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Send,
  ShieldCheck,
  Ban,
  Loader2,
  CheckCheck,
  Phone,
  Car,
} from "lucide-react";
import type { LeadItem } from "@/components/admin/LeadsKanban";
import type { SmsMessage } from "@/lib/crm/sms";
import {
  getLeadSmsThreadAction,
  sendLeadSmsAction,
  simulateInboundSmsReplyAction,
} from "@/lib/crm/sms-actions";

interface LeadSmsModalProps {
  lead: LeadItem | null;
  dealershipName?: string;
  isOpen: boolean;
  onClose: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function LeadSmsModal({ lead, dealershipName, isOpen, onClose }: LeadSmsModalProps) {
  const [thread, setThread] = useState<SmsMessage[]>([]);
  const [optedOut, setOptedOut] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && lead) {
      setError(null);
      setDraft(
        `Hi ${lead.name.split(" ")[0]}, thanks for enquiring about ${
          lead.vehicleTitle || "our vehicle"
        } at ${dealershipName || "our dealership"}. When suits for a test drive?`
      );
      getLeadSmsThreadAction(lead.id, lead.phone).then((res) => {
        if (res.success) {
          setThread(res.thread || []);
          setOptedOut(Boolean(res.optedOut));
        }
      });
    }
  }, [isOpen, lead, dealershipName]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread, isOpen]);

  if (!isOpen || !lead) return null;

  const sendMessage = async () => {
    if (!draft.trim() || sending || optedOut) return;
    setSending(true);
    setError(null);

    const res = await sendLeadSmsAction({
      leadId: lead.id,
      toPhone: lead.phone,
      message: draft,
    });

    setSending(false);
    if (!res.success) {
      setError(res.error || "Failed to send SMS");
      setOptedOut(Boolean(res.optedOut));
      return;
    }

    setThread(res.thread || []);
    setDraft("");
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessage();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleSimulateStop = async () => {
    setError(null);
    const res = await simulateInboundSmsReplyAction({
      leadId: lead.id,
      fromPhone: lead.phone,
      body: "STOP",
    });
    if (res.success) {
      setThread(res.thread || []);
      setOptedOut(Boolean(res.optedOut));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Two-Way SMS with ${lead.name}`}
    >
      <div className="w-full max-w-md h-[90dvh] sm:h-[600px] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
        {/* Modern Carfire Blue-Indigo Chat Header */}
        <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950 text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white font-black text-xs flex items-center justify-center shadow-inner">
                {getInitials(lead.name)}
              </div>
              <span
                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-blue-700 dark:ring-slate-900 ${
                  optedOut ? "bg-rose-400" : "bg-emerald-400"
                }`}
              />
            </div>

            <div className="min-w-0">
              <h2 className="font-bold text-sm leading-tight truncate">{lead.name}</h2>
              <div className="flex items-center gap-1.5 text-[11px] text-blue-100/90 truncate mt-0.5">
                <span className="font-mono">{lead.phone}</span>
                <span>•</span>
                <span>Two-Way SMS</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {lead.phone && (
              <a
                href={`tel:${lead.phone}`}
                title={`Call ${lead.name}`}
                aria-label={`Call ${lead.name}`}
                className="p-2 rounded-full text-blue-100 hover:bg-white/15 transition"
              >
                <Phone className="w-4 h-4" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close SMS Modal"
              className="p-2 rounded-full text-blue-100 hover:bg-white/15 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Vehicle Context Sub-strip (if linked to a vehicle) */}
        {lead.vehicleTitle && (
          <div className="px-4 py-1.5 bg-slate-900 dark:bg-slate-950 text-slate-200 text-[11px] font-medium flex items-center gap-1.5 border-t border-white/10 shrink-0">
            <Car className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">{lead.vehicleTitle}</span>
          </div>
        )}

        {/* Chat Wallpaper Canvas */}
        <div
          className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5"
          style={{
            backgroundImage:
              "radial-gradient(rgba(37, 99, 235, 0.08) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        >
          {/* System Notice Pill (Spam Act 2003) */}
          <div className="flex justify-center">
            {optedOut ? (
              <div className="max-w-[92%] px-3 py-1.5 rounded-xl bg-rose-100/95 dark:bg-rose-950/90 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-[11px] font-semibold flex items-center gap-1.5 shadow-xs text-center">
                <Ban className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Buyer replied STOP — Outbound SMS blocked under Spam Act 2003.
                </span>
              </div>
            ) : (
              <div className="max-w-[95%] px-3 py-1.5 rounded-xl bg-blue-50/95 dark:bg-slate-900 border border-blue-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 text-[10.5px] flex flex-wrap items-center justify-center gap-2 shadow-xs">
                <span className="inline-flex items-center gap-1 font-medium">
                  <ShieldCheck className="w-3 h-3 text-blue-600 dark:text-sky-400 shrink-0" />
                  <span>Spam Act 2003: &ldquo;Reply STOP to opt out&rdquo; auto-appended</span>
                </span>
                <button
                  type="button"
                  onClick={handleSimulateStop}
                  className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 text-[10px] font-bold text-blue-700 dark:text-sky-300 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 transition"
                >
                  Simulate STOP
                </button>
              </div>
            )}
          </div>

          {/* Empty State */}
          {thread.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="px-4 py-2 rounded-xl bg-white/90 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 shadow-xs">
                No SMS messages yet. Send the first reply below.
              </div>
            </div>
          ) : (
            thread.map((msg) => {
              const isOutbound = msg.direction === "outbound";
              return (
                <div
                  key={msg.id}
                  className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`relative max-w-[82%] px-3 py-2 text-[12.5px] leading-relaxed shadow-xs whitespace-pre-line ${
                      isOutbound
                        ? "bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl rounded-tr-xs"
                        : "bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-2xl rounded-tl-xs"
                    }`}
                  >
                    <div>{msg.body}</div>
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                        isOutbound
                          ? "text-blue-100/80"
                          : "text-slate-400 dark:text-slate-400"
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {isOutbound && (
                        <CheckCheck className="w-3.5 h-3.5 text-sky-200 shrink-0" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endOfMessagesRef} />
        </div>

        {/* Error Toast Strip */}
        {error && (
          <div className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/80 border-t border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-[11px] font-semibold shrink-0">
            {error}
          </div>
        )}

        {/* Bottom Composer Bar */}
        <form
          onSubmit={handleSend}
          className="px-3 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex items-end gap-2 shrink-0"
        >
          <textarea
            rows={2}
            disabled={optedOut}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              optedOut ? "Messaging disabled (STOP received)" : "Type an SMS message..."
            }
            className="flex-1 resize-none px-3.5 py-2 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={sending || optedOut || !draft.trim()}
            title="Send SMS"
            aria-label="Send SMS"
            className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white flex items-center justify-center shadow-md disabled:opacity-45 disabled:cursor-not-allowed transition shrink-0"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4 translate-x-0.5" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
