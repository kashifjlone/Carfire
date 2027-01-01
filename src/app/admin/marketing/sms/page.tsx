import React from "react";
import Link from "next/link";
import { ArrowRight, MessageSquare } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { buildContactsFromRecords } from "@/lib/crm/contacts";
import { fetchTenantMessages } from "@/lib/crm/message-log";
import {
  fetchMarketingCampaigns,
  listMarketingOptOuts,
} from "@/lib/marketing/store";
import {
  fetchTenantCustomers,
  fetchTenantLeads,
  fetchTenantVehicles,
} from "@/lib/supabase/queries";
import { BroadcastCampaignHub } from "@/components/admin/BroadcastCampaignHub";

export const dynamic = "force-dynamic";

export default async function AdminSmsMarketingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [messages, { leads }, customers, { vehicles }, campaigns, optOuts] = await Promise.all([
    fetchTenantMessages(ctx.dealershipId),
    fetchTenantLeads(ctx.dealershipId, null, { limit: 1000 }),
    fetchTenantCustomers(ctx.dealershipId, { limit: 1000 }),
    fetchTenantVehicles(ctx.dealershipId),
    fetchMarketingCampaigns(ctx.dealershipId, "sms"),
    listMarketingOptOuts(ctx.dealershipId, "sms"),
  ]);

  const contacts = buildContactsFromRecords({ customers, leads });
  const smsLogs = messages.filter((m) => m.channel === "sms" || m.channel === "whatsapp");

  const publishedVehicles = vehicles
    .filter((v) => !v.deleted_at && v.availability !== "sold")
    .slice(0, 100)
    .map((v) => ({
      id: v.id,
      year: v.year,
      make: v.make,
      model: v.model,
      variant: v.variant,
      stockNumber: v.stock_number,
      totalPriceCents: v.total_price_cents,
      odometerKm: v.odometer_km,
      bodyType: v.body_type,
      slug: v.slug,
    }));

  const dealershipOrigin = ctx.primaryDomain
    ? `https://${ctx.primaryDomain.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`
    : (process.env.NEXT_PUBLIC_APP_URL || "https://carfire.co.uk").replace(/\/+$/, "");

  const canManage =
    !ctx.isSupportView && ["owner", "admin", "manager"].includes(ctx.role);

  const smsLogPanel = (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 text-sm font-black">
        SMS &amp; WhatsApp Outreach Log ({smsLogs.length})
      </div>

      {smsLogs.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          No SMS or WhatsApp messages logged yet. Send a broadcast campaign above or open any lead in Leads &amp; CRM.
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
                <p className="text-xs text-slate-500 whitespace-pre-wrap">{m.body}</p>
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
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">SMS Broadcasts &amp; WhatsApp Marketing</h1>
          <p className="text-sm text-slate-500 mt-1">
            Broadcast &ldquo;New Stock Just Arrived&rdquo; SMS alerts to filtered CRM contacts with automatic Spam Act 2003 STOP opt-out protection.
          </p>
        </div>

        <Link
          href="/admin/leads"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-900 hover:opacity-90 text-white text-xs font-bold transition shadow-sm self-start"
        >
          <span>Open Leads &amp; CRM</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <BroadcastCampaignHub
        dealershipId={ctx.dealershipId}
        dealershipName={ctx.dealershipName}
        dealershipOrigin={dealershipOrigin}
        channel="sms"
        canManage={canManage}
        contacts={contacts}
        vehicles={publishedVehicles}
        initialCampaigns={campaigns}
        initialOptOuts={optOuts}
        singleTabLabel={`SMS & WhatsApp Log (${smsLogs.length})`}
        singleTabContent={smsLogPanel}
      />
    </div>
  );
}
