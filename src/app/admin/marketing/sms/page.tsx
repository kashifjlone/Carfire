import React from "react";
import Link from "next/link";
import { MessageSquare, ShieldCheck, ArrowRight } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantMessages } from "@/lib/crm/message-log";

export const dynamic = "force-dynamic";

export default async function AdminSmsMarketingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const messages = await fetchTenantMessages(ctx.dealershipId);
  const smsLogs = messages.filter((m) => m.channel === "sms" || m.channel === "whatsapp");

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">SMS &amp; WhatsApp Marketing</h1>
          <p className="text-sm text-slate-500 mt-1">
            Track two-way SMS and WhatsApp customer outreach with automatic Australian Spam Act 2003 opt-out compliance.
          </p>
        </div>

        <Link
          href="/admin/leads"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm self-start"
        >
          <span>Open Leads &amp; Send SMS</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 flex items-center gap-3 text-xs text-indigo-900 dark:text-indigo-200 font-semibold">
        <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
        <span>
          Every outbound SMS automatically appends a Spam Act opt-out footer and respects STOP/UNSUBSCRIBE keywords.
        </span>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 text-sm font-black">
          SMS &amp; WhatsApp Outreach Log ({smsLogs.length})
        </div>

        {smsLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No SMS or WhatsApp messages logged yet. Open any lead in Leads &amp; CRM to start a conversation.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {smsLogs.map((m) => (
              <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    {m.channel === "whatsapp" ? (
                      <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                    )}
                    <span className="font-bold uppercase">{m.channel}</span>
                    <span className="text-slate-400">•</span>
                    <span className="font-mono font-semibold">
                      {m.recipientName} ({m.recipientAddress})
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {m.subjectOrVehicle}
                  </div>
                  <p className="text-xs text-slate-500">{m.body}</p>
                </div>

                <div className="text-right shrink-0 space-y-1">
                  <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    {m.status}
                  </span>
                  <div className="text-[11px] text-slate-400">
                    {new Date(m.createdAt).toLocaleString("en-AU")}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
