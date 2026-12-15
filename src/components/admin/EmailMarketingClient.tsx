"use client";

import React, { useState } from "react";
import { Mail, Send, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { sendMarketingEmailAction } from "@/lib/marketing/actions";

interface EmailLogItem {
  id: string;
  recipient: string;
  contextLabel: string;
  body: string;
  status: string;
  createdAt: string;
}

export function EmailMarketingClient({
  dealershipId,
  dealershipName,
  initialLogs,
}: {
  dealershipId: string;
  dealershipName: string;
  initialLogs: EmailLogItem[];
}) {
  const [toEmail, setToEmail] = useState("");
  const [toName, setToName] = useState("");
  const [subject, setSubject] = useState(`New Drive-Away Stock at ${dealershipName}`);
  const [message, setMessage] = useState(
    `Hi,\n\nWe have just added fresh drive-away vehicles to our ${dealershipName} showroom. Visit our website or reply to book a test drive today.\n\nRegards,\n${dealershipName}`
  );
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [logs, setLogs] = useState<EmailLogItem[]>(initialLogs);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSending(true);
    const res = await sendMarketingEmailAction({
      dealershipId,
      toEmail,
      toName,
      subject,
      message,
    });
    setSending(false);

    if (!res.success) {
      setFeedback({ type: "err", text: res.error || "Failed to send email." });
      return;
    }

    setLogs((prev) => [
      {
        id: `local-${Date.now()}`,
        recipient: toEmail,
        contextLabel: subject,
        body: message,
        status: res.mode === "live" ? "sent" : "sandbox",
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setToEmail("");
    setToName("");
    setFeedback({
      type: "ok",
      text:
        res.mode === "live"
          ? "Marketing email dispatched via Brevo!"
          : "Email logged in sandbox mode (configure BREVO_API_KEY for live delivery).",
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* Compose Email */}
      <form
        onSubmit={handleSend}
        className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4 self-start"
      >
        <div className="flex items-center gap-2 text-sm font-black border-b border-slate-100 dark:border-slate-800 pb-3">
          <Mail className="w-4 h-4 text-blue-600" />
          <span>Send Customer Offer / Follow-Up</span>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Recipient Name *</label>
          <input
            type="text"
            required
            value={toName}
            onChange={(e) => setToName(e.target.value)}
            placeholder="e.g. Sarah Johnson"
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Recipient Email *</label>
          <input
            type="email"
            required
            value={toEmail}
            onChange={(e) => setToEmail(e.target.value)}
            placeholder="buyer@example.com.au"
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Subject *</label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Message *</label>
          <textarea
            rows={5}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              feedback.type === "err"
                ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 text-rose-700 dark:text-rose-300"
                : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {feedback.type === "err" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={sending}
          className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span>Send Email</span>
        </button>
      </form>

      {/* Sent Email Log */}
      <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 text-sm font-black">
          Recent Outbound Emails ({logs.length})
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No outbound marketing emails logged yet.
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">{log.recipient}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    {log.status}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {log.contextLabel}
                </div>
                <p className="text-xs text-slate-500 line-clamp-2">{log.body}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
