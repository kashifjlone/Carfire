import React from "react";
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
import { EmailMarketingClient } from "@/components/admin/EmailMarketingClient";

export const dynamic = "force-dynamic";

export default async function AdminEmailMarketingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [messages, { leads }, customers, { vehicles }, campaigns, optOuts] = await Promise.all([
    fetchTenantMessages(ctx.dealershipId),
    fetchTenantLeads(ctx.dealershipId, null, { limit: 1000 }),
    fetchTenantCustomers(ctx.dealershipId, { limit: 1000 }),
    fetchTenantVehicles(ctx.dealershipId),
    fetchMarketingCampaigns(ctx.dealershipId, "email"),
    listMarketingOptOuts(ctx.dealershipId, "email"),
  ]);

  const contacts = buildContactsFromRecords({ customers, leads });
  const emailLogs = messages
    .filter((m) => m.channel === "email")
    .map((m) => ({
      id: m.id,
      recipient: `${m.recipientName} (${m.recipientAddress})`,
      contextLabel: m.subjectOrVehicle,
      body: m.body,
      status: m.status,
      createdAt: m.createdAt,
    }));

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

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Email Marketing &amp; Broadcast Campaigns</h1>
        <p className="text-sm text-slate-500 mt-1">
          Send filtered &ldquo;New Stock Just Arrived&rdquo; email campaigns to saved CRM contacts with Spam Act 2003 one-click unsubscribe compliance.
        </p>
      </div>

      <BroadcastCampaignHub
        dealershipId={ctx.dealershipId}
        dealershipName={ctx.dealershipName}
        dealershipOrigin={dealershipOrigin}
        channel="email"
        canManage={canManage}
        contacts={contacts}
        vehicles={publishedVehicles}
        initialCampaigns={campaigns}
        initialOptOuts={optOuts}
        singleTabLabel={`Single Email & Log (${emailLogs.length})`}
        singleTabContent={
          <EmailMarketingClient
            dealershipId={ctx.dealershipId}
            dealershipName={ctx.dealershipName}
            initialLogs={emailLogs}
          />
        }
      />
    </div>
  );
}
