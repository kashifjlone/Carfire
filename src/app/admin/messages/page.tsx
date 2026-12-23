import React from "react";
import Link from "next/link";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantMessages } from "@/lib/crm/message-log";
import { MessageSquare, Mail, CheckCircle2, Ban, ArrowLeft } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage() {
  const ctx = await getAuthenticatedTenantContext();
  const messages = await fetchTenantMessages(ctx.dealershipId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">
            Customer Message History
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Centralized audit log of outbound SMS, WhatsApp quotes, and email notifications for{" "}
            {ctx.dealershipName}.
          </p>
        </div>

        <Link
          href="/admin/leads"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-xs font-bold transition shadow-sm self-start"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Leads &amp; CRM</span>
        </Link>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3 px-5">Channel</th>
                <th className="py-3 px-5">Recipient</th>
                <th className="py-3 px-5">Context / Vehicle</th>
                <th className="py-3 px-5">Message</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5 text-right">Sent At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {messages.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                  <td className="py-3.5 px-5 font-bold uppercase">
                    <span className="inline-flex items-center gap-1.5">
                      {m.channel === "whatsapp" ? (
                        <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                      ) : m.channel === "email" ? (
                        <Mail className="w-3.5 h-3.5 text-blue-500" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                      )}
                      <span>{m.channel}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-5">
                    <div className="font-bold">{m.recipientName}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {m.recipientAddress}
                    </div>
                  </td>
                  <td className="py-3.5 px-5 font-semibold">{m.subjectOrVehicle}</td>
                  <td className="py-3.5 px-5 max-w-xs truncate text-slate-500">{m.body}</td>
                  <td className="py-3.5 px-5">
                    {m.status === "blocked" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                        <Ban className="w-3 h-3" />
                        <span>Blocked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{m.status}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono text-slate-400">
                    {new Date(m.createdAt).toLocaleString("en-AU")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
