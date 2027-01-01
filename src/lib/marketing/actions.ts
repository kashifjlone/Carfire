"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/rbac";
import { buildContactsFromRecords } from "@/lib/crm/contacts";
import { logOutboundMessage } from "@/lib/crm/message-log";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { sendTransactionalSms } from "@/lib/notifications/sms";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  fetchTenantCustomers,
  fetchTenantLeads,
  fetchTenantVehicles,
} from "@/lib/supabase/queries";
import {
  MAX_BROADCAST_RECIPIENTS_PER_SEND,
  appendEmailComplianceFooter,
  buildCompliantEmailHtml,
  buildCompliantSmsBody,
  buildUnsubscribeUrl,
  filterBroadcastAudience,
  personalizeMessage,
  signUnsubscribeToken,
  type AudienceFilter,
  type BroadcastChannel,
  type MarketingCampaignRecord,
  type MarketingOptOutRecord,
} from "./campaigns";
import {
  isRecipientOptedOut,
  listMarketingOptOuts,
  persistMarketingCampaign,
  recordMarketingOptOut,
  removeMarketingOptOut,
} from "./store";

const SendMarketingEmailSchema = z.object({
  dealershipId: z.string().min(1),
  toEmail: z.string().email("Please enter a valid recipient email"),
  toName: z.string().trim().min(1, "Recipient name is required").max(120),
  subject: z.string().trim().min(3, "Subject is required").max(160),
  message: z.string().trim().min(5, "Message body is required").max(4000),
});

const AudienceFilterSchema = z.object({
  interestKeyword: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  stage: z.string().trim().max(40).optional(),
  excludeWon: z.boolean().optional(),
});

const SendBroadcastSchema = z.object({
  dealershipId: z.string().min(1),
  channel: z.enum(["email", "sms"]),
  name: z.string().trim().min(2, "Campaign name is required").max(120),
  subject: z.string().trim().max(160).optional(),
  body: z.string().trim().min(5, "Campaign message is required").max(4000),
  vehicleId: z.string().trim().max(100).optional().nullable(),
  audienceFilter: AudienceFilterSchema.default({}),
  confirmSend: z.literal(true, {
    errorMap: () => ({ message: "Please confirm the campaign before sending." }),
  }),
});

const OptOutSchema = z.object({
  dealershipId: z.string().min(1),
  channel: z.enum(["email", "sms"]),
  recipient: z.string().trim().min(3, "Recipient email or mobile is required").max(160),
  reason: z.string().trim().max(240).optional(),
});

function resolveDealershipOrigin(context: {
  primaryDomain?: string | null;
  dealershipSlug?: string;
}): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://carfire.co.uk").replace(/\/+$/, "");
  if (context.primaryDomain?.trim()) {
    const domain = context.primaryDomain.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    return `https://${domain}`;
  }
  return appUrl;
}

async function resolveBranchAddress(dealershipId: string, branchId: string): Promise<string | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;
  try {
    const { data } = await admin
      .from("branches")
      .select("address, suburb, state, postcode")
      .eq("dealership_id", dealershipId)
      .eq("id", branchId)
      .maybeSingle();
    if (!data) return null;
    const parts = [data.address, data.suburb, data.state, data.postcode]
      .filter(Boolean)
      .map((p) => String(p).trim());
    return parts.length > 0 ? parts.join(", ") : null;
  } catch {
    return null;
  }
}

export async function sendMarketingEmailAction(rawInput: unknown): Promise<{
  success: boolean;
  mode?: "live" | "sandbox";
  error?: string;
}> {
  const parsed = SendMarketingEmailSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid email input",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const optedOut = await isRecipientOptedOut(rbac.context.dealershipId, "email", data.toEmail);
  if (optedOut) {
    return {
      success: false,
      error: `Blocked by Spam Act 2003: ${data.toEmail} has unsubscribed from marketing emails.`,
    };
  }

  const origin = resolveDealershipOrigin(rbac.context);
  const address = await resolveBranchAddress(rbac.context.dealershipId, rbac.context.branchId);
  const unsubToken = signUnsubscribeToken({
    dealershipId: rbac.context.dealershipId,
    channel: "email",
    recipient: data.toEmail,
  });
  const unsubscribeUrl = buildUnsubscribeUrl(origin, unsubToken);

  const textContent = appendEmailComplianceFooter({
    textContent: data.message,
    dealershipName: rbac.context.dealershipName,
    dealershipAddress: address,
    unsubscribeUrl,
  });

  const htmlContent = buildCompliantEmailHtml({
    textContent: data.message,
    dealershipName: rbac.context.dealershipName,
    dealershipAddress: address,
    unsubscribeUrl,
  });

  const result = await sendTransactionalEmail({
    toEmail: data.toEmail,
    toName: data.toName,
    subject: data.subject,
    textContent,
    htmlContent,
    senderName: rbac.context.dealershipName,
    replyTo: rbac.context.userEmail
      ? { email: rbac.context.userEmail, name: rbac.context.dealershipName }
      : undefined,
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });

  if (!result.success) {
    return { success: false, error: result.error || "Email dispatch failed" };
  }

  logOutboundMessage({
    dealershipId: rbac.context.dealershipId,
    channel: "email",
    recipientName: data.toName,
    recipientAddress: data.toEmail,
    subjectOrVehicle: data.subject,
    body: data.message.slice(0, 500),
    status: "sent",
  });

  revalidatePath("/admin/marketing/email");
  return { success: true, mode: result.mode };
}

export async function sendMarketingBroadcastAction(rawInput: unknown): Promise<{
  success: boolean;
  error?: string;
  campaign?: MarketingCampaignRecord;
  mode?: "live" | "sandbox";
}> {
  const parsed = SendBroadcastSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid campaign payload",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager"], data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const ctx = rbac.context;
  const channel: BroadcastChannel = data.channel;

  if (channel === "email" && (!data.subject || data.subject.trim().length < 3)) {
    return { success: false, error: "Email subject line must be at least 3 characters." };
  }

  if (channel === "sms" && data.body.length > 480) {
    return { success: false, error: "SMS campaign message must be 480 characters or fewer." };
  }

  // Re-compute audience strictly on the server (never trust client-supplied recipient lists)
  const [{ leads }, customers, optOuts, { vehicles }, branchAddress] = await Promise.all([
    fetchTenantLeads(ctx.dealershipId, null, { limit: 1000 }),
    fetchTenantCustomers(ctx.dealershipId, { limit: 1000 }),
    listMarketingOptOuts(ctx.dealershipId, channel),
    fetchTenantVehicles(ctx.dealershipId),
    resolveBranchAddress(ctx.dealershipId, ctx.branchId),
  ]);

  const contacts = buildContactsFromRecords({ customers, leads });
  const filter: AudienceFilter = {
    interestKeyword: data.audienceFilter.interestKeyword || "",
    source: data.audienceFilter.source || "all",
    stage: data.audienceFilter.stage || "all",
    excludeWon: Boolean(data.audienceFilter.excludeWon),
  };

  const audience = filterBroadcastAudience({
    contacts,
    channel,
    filter,
    optedOutRecipients: optOuts.map((o) => o.recipient),
  });

  if (audience.eligible.length === 0) {
    return {
      success: false,
      error:
        audience.skippedOptOut.length > 0
          ? `All ${audience.skippedOptOut.length} matched contact(s) have opted out under the Spam Act.`
          : "No eligible contacts match this audience filter.",
    };
  }

  if (audience.eligible.length > MAX_BROADCAST_RECIPIENTS_PER_SEND) {
    return {
      success: false,
      error: `Too many recipients (${audience.eligible.length}). Please narrow your audience filter to ${MAX_BROADCAST_RECIPIENTS_PER_SEND} or fewer contacts per broadcast.`,
    };
  }

  const origin = resolveDealershipOrigin(ctx);
  const selectedVehicle = data.vehicleId
    ? vehicles.find((v) => v.id === data.vehicleId) || null
    : null;
  const vehicleUrl =
    selectedVehicle?.slug && origin ? `${origin}/vehicles/${selectedVehicle.slug}` : undefined;
  const vehicleTitle = selectedVehicle
    ? `${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model}`.trim()
    : undefined;

  let sentCount = 0;
  let failedCount = 0;
  let liveUsed = false;

  const recipientResults: Array<{
    name: string;
    address: string;
    status: "sent" | "sandbox" | "skipped_opt_out" | "failed";
    error?: string;
  }> = audience.skippedOptOut.map((r) => ({
    name: r.name,
    address: r.address,
    status: "skipped_opt_out",
  }));

  // Dispatch in small concurrent batches (5 at a time)
  const BATCH_SIZE = 5;
  for (let i = 0; i < audience.eligible.length; i += BATCH_SIZE) {
    const batch = audience.eligible.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (recipient) => {
        const personalized = personalizeMessage(data.body, recipient.name);

        if (channel === "email") {
          const unsubToken = signUnsubscribeToken({
            dealershipId: ctx.dealershipId,
            channel: "email",
            recipient: recipient.address,
          });
          const unsubscribeUrl = buildUnsubscribeUrl(origin, unsubToken);
          const textContent = appendEmailComplianceFooter({
            textContent: personalized,
            dealershipName: ctx.dealershipName,
            dealershipAddress: branchAddress,
            unsubscribeUrl,
          });
          const htmlContent = buildCompliantEmailHtml({
            textContent: personalized,
            dealershipName: ctx.dealershipName,
            dealershipAddress: branchAddress,
            unsubscribeUrl,
            vehicleUrl,
            vehicleTitle,
          });

          const res = await sendTransactionalEmail({
            toEmail: recipient.address,
            toName: recipient.name,
            subject: data.subject!.trim(),
            textContent,
            htmlContent,
            senderName: ctx.dealershipName,
            replyTo: ctx.userEmail
              ? { email: ctx.userEmail, name: ctx.dealershipName }
              : undefined,
            headers: {
              "List-Unsubscribe": `<${unsubscribeUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          });

          return { recipient, res };
        }

        const smsBody = buildCompliantSmsBody({
          body: personalized,
          dealershipName: ctx.dealershipName,
        });
        const res = await sendTransactionalSms({
          toE164: recipient.address,
          body: smsBody,
        });
        return { recipient, res };
      })
    );

    for (const { recipient, res } of results) {
      if (res.mode === "live") liveUsed = true;
      if (res.success) {
        sentCount += 1;
        recipientResults.push({
          name: recipient.name,
          address: recipient.address,
          status: res.mode === "live" ? "sent" : "sandbox",
        });
      } else {
        failedCount += 1;
        recipientResults.push({
          name: recipient.name,
          address: recipient.address,
          status: "failed",
          error: res.error,
        });
      }
    }
  }

  const mode: "live" | "sandbox" = liveUsed ? "live" : "sandbox";
  const status: MarketingCampaignRecord["status"] =
    sentCount === 0 && failedCount > 0
      ? "failed"
      : failedCount > 0
      ? "partial"
      : "sent";

  const campaign = await persistMarketingCampaign({
    dealershipId: ctx.dealershipId,
    channel,
    name: data.name,
    subject: channel === "email" ? data.subject!.trim() : null,
    body: data.body,
    vehicleId: selectedVehicle?.id || null,
    audienceFilter: filter,
    totalRecipients: audience.eligible.length + audience.skippedOptOut.length,
    sentCount,
    skippedOptOut: audience.skippedOptOut.length,
    failedCount,
    status,
    mode,
    createdBy: ctx.userId,
    recipients: recipientResults,
  });

  logOutboundMessage({
    dealershipId: ctx.dealershipId,
    channel,
    recipientName: `Broadcast: ${data.name}`,
    recipientAddress: `${sentCount} sent (${audience.skippedOptOut.length} opted-out skipped)`,
    subjectOrVehicle:
      channel === "email" ? data.subject!.trim() : vehicleTitle || data.name,
    body: data.body.slice(0, 500),
    status: sentCount > 0 ? "sent" : "blocked",
  });

  revalidatePath(channel === "email" ? "/admin/marketing/email" : "/admin/marketing/sms");
  revalidatePath("/admin/messages");

  return { success: true, campaign, mode };
}

export async function addManualOptOutAction(rawInput: unknown): Promise<{
  success: boolean;
  error?: string;
  optOut?: MarketingOptOutRecord;
}> {
  const parsed = OptOutSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid opt-out input",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager"], data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const recorded = await recordMarketingOptOut({
    dealershipId: rbac.context.dealershipId,
    channel: data.channel,
    recipient: data.recipient,
    source: "manual",
    reason: data.reason || "Manually suppressed by staff",
  });

  if (!recorded.success || !recorded.normalized) {
    return { success: false, error: recorded.error || "Could not add opt-out." };
  }

  revalidatePath(data.channel === "email" ? "/admin/marketing/email" : "/admin/marketing/sms");

  return {
    success: true,
    optOut: {
      id: `optout-${Date.now()}`,
      dealershipId: rbac.context.dealershipId,
      channel: data.channel,
      recipient: recorded.normalized,
      reason: data.reason || "Manually suppressed by staff",
      source: "manual",
      createdAt: new Date().toISOString(),
    },
  };
}

export async function removeOptOutAction(rawInput: unknown): Promise<{
  success: boolean;
  error?: string;
}> {
  const parsed = OptOutSchema.omit({ reason: true }).safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid input" };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager"], data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const res = await removeMarketingOptOut({
    dealershipId: rbac.context.dealershipId,
    channel: data.channel,
    recipient: data.recipient,
  });

  if (!res.success) {
    return { success: false, error: res.error || "Could not remove opt-out." };
  }

  revalidatePath(data.channel === "email" ? "/admin/marketing/email" : "/admin/marketing/sms");
  return { success: true };
}
