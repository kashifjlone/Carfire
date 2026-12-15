import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantMessages } from "@/lib/crm/message-log";
import { EmailMarketingClient } from "@/components/admin/EmailMarketingClient";

export const dynamic = "force-dynamic";

export default async function AdminEmailMarketingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const messages = await fetchTenantMessages(ctx.dealershipId);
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

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Email Marketing &amp; Buyer Follow-Up</h1>
        <p className="text-sm text-slate-500 mt-1">
          Send targeted stock announcements or follow-ups via Brevo transactional email and track outbound logs.
        </p>
      </div>

      <EmailMarketingClient
        dealershipId={ctx.dealershipId}
        dealershipName={ctx.dealershipName}
        initialLogs={emailLogs}
      />
    </div>
  );
}
