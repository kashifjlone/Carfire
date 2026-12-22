"use client";

import React, { useEffect, useState } from "react";
import { X, Send, MessageSquare, ShieldAlert, Ban, Loader2 } from "lucide-react";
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

export function LeadSmsModal({ lead, dealershipName, isOpen, onClose }: LeadSmsModalProps) {
  const [thread, setThread] = useState<SmsMessage[]>([]);
  const [optedOut, setOptedOut] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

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

  if (!isOpen || !lead) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4 text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-base">Two-Way SMS • {lead.name}</h2>
              <div className="text-xs text-slate-500 font-mono">{lead.phone}</div>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close SMS Modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Spam Act 2003 Opt-Out Banner */}
        {optedOut ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <Ban className="w-4 h-4 shrink-0" />
            <span>Contact Opted Out (STOP received) — Outbound SMS blocked under Spam Act 2003.</span>
          </div>
        ) : (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-[11px] flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="w-3.5 h-3.5 text-emerald-600" />
              Spam Act 2003: &quot;Reply STOP to opt out&quot; auto-appended
            </span>
            <button
              type="button"
              onClick={handleSimulateStop}
              className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-[10px] font-bold hover:bg-rose-50 hover:text-rose-700 transition"
            >
              Simulate Buyer STOP
            </button>
          </div>
        )}

        {/* Thread History */}
        <div className="space-y-2.5 max-h-60 overflow-y-auto p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
          {thread.length === 0 ? (
            <div className="text-center text-xs text-slate-400 py-6">
              No SMS messages yet. Send the first reply below.
            </div>
          ) : (
            thread.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.direction === "outbound" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs whitespace-pre-line ${
                    msg.direction === "outbound"
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-sm"
                  }`}
                >
                  {msg.body}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 px-1">
                  {msg.direction === "outbound" ? "Dealer" : "Buyer"} • {msg.timestamp}
                </span>
              </div>
            ))
          )}
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSend} className="space-y-2.5">
          <textarea
            rows={3}
            disabled={optedOut}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write SMS reply to buyer..."
            className="w-full p-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sending || optedOut || !draft.trim()}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Send SMS</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
