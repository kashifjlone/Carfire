"use server";

import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { logOutboundMessage } from "@/lib/crm/message-log";
import type { LeadActivityEntry } from "@/lib/crm/actions";
import {
  buildWhatsAppLaunchUrl,
  CALL_OUTCOME_LABELS,
  formatChatTimestamp,
  type CallOutcome,
  type UnifiedChatMessage,
} from "@/lib/crm/omnichannel";
import { buildLeadReplyToAddress } from "@/lib/crm/inbound-email";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SendEmailReplySchema = z.object({
  dealershipId: z.string().min(1),
  leadId: z.string().min(1),
  toEmail: z.string().email("Please provide a valid buyer email address."),
  toName: z.string().min(1),
  subject: z.string().trim().min(2, "Email subject is required.").max(180),
  body: z.string().trim().min(2, "Email message cannot be empty.").max(4000),
  vehicleTitle: z.string().optional(),
  dealershipName: z.string().optional(),
  dealershipSlug: z.string().optional(),
});

const SimulateInboundEmailSchema = z.object({
  dealershipId: z.string().min(1),
  leadId: z.string().min(1),
  fromEmail: z.string().email("Buyer email address is required."),
  fromName: z.string().min(1),
  subject: z.string().trim().min(1).max(180),
  body: z.string().trim().min(1, "Reply body cannot be empty.").max(4000),
});

const SendLiveChatReplySchema = z.object({
  dealershipId: z.string().min(1),
  leadId: z.string().min(1),
  body: z.string().trim().min(1, "Reply cannot be empty.").max(1500),
  senderName: z.string().trim().max(100).optional(),
});

const LogWhatsAppSchema = z.object({
  dealershipId: z.string().min(1),
  leadId: z.string().min(1),
  toPhone: z.string().min(6, "Valid buyer phone number is required."),
  toName: z.string().min(1),
  message: z.string().trim().min(1, "WhatsApp message cannot be empty.").max(2000),
  vehicleTitle: z.string().optional(),
});

const LogCallOutcomeSchema = z.object({
  dealershipId: z.string().min(1),
  leadId: z.string().min(1),
  phone: z.string().optional(),
  outcome: z.enum(["answered", "no_answer", "voicemail", "callback_requested"]),
  notes: z.string().trim().max(1000).optional(),
});

export interface OmnichannelActionResult {
  success: boolean;
  error?: string;
  mode?: "live" | "sandbox";
  waUrl?: string;
  message?: UnifiedChatMessage;
  activity?: LeadActivityEntry;
}

/**
 * Server Action: Send an in-app Email reply to a buyer via Brevo v3
 * and record it in `lead_activities` (`email_sent`) + `outbound_message_logs`.
 */
export async function sendLeadEmailReplyAction(
  rawInput: unknown
): Promise<OmnichannelActionResult> {
  const parsed = SendEmailReplySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid email payload.",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  let resolvedSlug = data.dealershipSlug?.trim() || undefined;
  if (!resolvedSlug && UUID_REGEX.test(data.dealershipId) && process.env.NODE_ENV !== "test") {
    const admin = createServiceRoleClient();
    if (admin) {
      const { data: dealer } = await admin
        .from("dealerships")
        .select("slug")
        .eq("id", data.dealershipId)
        .maybeSingle();
      if (dealer?.slug) resolvedSlug = String(dealer.slug);
    }
  }

  const replyToEmail = buildLeadReplyToAddress(data.leadId, {
    dealershipSlug: resolvedSlug,
  });
  const dispatch = await sendTransactionalEmail({
    toEmail: data.toEmail,
    toName: data.toName,
    subject: data.subject,
    textContent: data.body,
    senderName: data.dealershipName,
    replyTo: replyToEmail
      ? {
          email: replyToEmail,
          name: data.dealershipName || "Carfire Dealership",
        }
      : undefined,
  });

  if (!dispatch.success) {
    return {
      success: false,
      mode: dispatch.mode,
      error: dispatch.error || "Email delivery failed.",
    };
  }

  const nowIso = new Date().toISOString();
  const details: Record<string, unknown> = {
    channel: "email",
    direction: "outbound",
    toEmail: data.toEmail,
    subject: data.subject,
    body: data.body,
    note: `Email sent: ${data.subject}`,
    mode: dispatch.mode,
    messageId: dispatch.messageId,
  };

  let persistedId = `email-${Date.now()}`;
  let persistedAt = nowIso;

  if (UUID_REGEX.test(data.leadId) && process.env.NODE_ENV !== "test") {
    const admin = createServiceRoleClient();
    if (admin) {
      const { data: inserted } = await admin
        .from("lead_activities")
        .insert({
          dealership_id: data.dealershipId,
          lead_id: data.leadId,
          user_id:
            rbac.context?.userId && UUID_REGEX.test(rbac.context.userId)
              ? rbac.context.userId
              : null,
          activity_type: "email_sent",
          details,
        })
        .select("id, created_at")
        .single();

      if (inserted?.id) {
        persistedId = String(inserted.id);
        persistedAt = String(inserted.created_at || nowIso);
      }
    }
  }

  logOutboundMessage({
    dealershipId: data.dealershipId,
    channel: "email",
    recipientName: data.toName,
    recipientAddress: data.toEmail,
    subjectOrVehicle: data.subject || data.vehicleTitle || "Lead Reply",
    body: data.body,
    status: "sent",
  });

  return {
    success: true,
    mode: dispatch.mode,
    message: {
      id: persistedId,
      channel: "email",
      direction: "outbound",
      subject: data.subject,
      body: data.body,
      status: dispatch.mode,
      createdAt: persistedAt,
      timestampLabel: formatChatTimestamp(persistedAt),
    },
    activity: {
      id: persistedId,
      activityType: "email_sent",
      details,
      createdAt: persistedAt,
    },
  };
}

/**
 * Server Action: Log a composed WhatsApp reply in `lead_activities` (`whatsapp_click`)
 * + `outbound_message_logs`, and return the prefilled `wa.me` launch URL.
 */
export async function logLeadWhatsAppMessageAction(
  rawInput: unknown
): Promise<OmnichannelActionResult> {
  const parsed = LogWhatsAppSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid WhatsApp payload.",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const waUrl = buildWhatsAppLaunchUrl(data.toPhone, data.message);
  if (!waUrl) {
    return {
      success: false,
      error: "Please provide a valid buyer phone number for WhatsApp.",
    };
  }

  const nowIso = new Date().toISOString();
  const details: Record<string, unknown> = {
    channel: "whatsapp",
    direction: "outbound",
    phone: data.toPhone,
    body: data.message,
    note: `WhatsApp sent: ${data.message}`,
  };

  let persistedId = `wa-${Date.now()}`;
  let persistedAt = nowIso;

  if (UUID_REGEX.test(data.leadId) && process.env.NODE_ENV !== "test") {
    const admin = createServiceRoleClient();
    if (admin) {
      const { data: inserted } = await admin
        .from("lead_activities")
        .insert({
          dealership_id: data.dealershipId,
          lead_id: data.leadId,
          user_id:
            rbac.context?.userId && UUID_REGEX.test(rbac.context.userId)
              ? rbac.context.userId
              : null,
          activity_type: "whatsapp_click",
          details,
        })
        .select("id, created_at")
        .single();

      if (inserted?.id) {
        persistedId = String(inserted.id);
        persistedAt = String(inserted.created_at || nowIso);
      }
    }
  }

  logOutboundMessage({
    dealershipId: data.dealershipId,
    channel: "whatsapp",
    recipientName: data.toName,
    recipientAddress: data.toPhone,
    subjectOrVehicle: data.vehicleTitle || "WhatsApp Chat",
    body: data.message,
    status: "sent",
  });

  return {
    success: true,
    waUrl,
    message: {
      id: persistedId,
      channel: "whatsapp",
      direction: "outbound",
      body: data.message,
      status: "opened_whatsapp",
      createdAt: persistedAt,
      timestampLabel: formatChatTimestamp(persistedAt),
    },
    activity: {
      id: persistedId,
      activityType: "whatsapp_click",
      details,
      createdAt: persistedAt,
    },
  };
}

/**
 * Server Action: Log a quick 1-click phone call outcome (`answered`, `no_answer`, `voicemail`, `callback_requested`)
 * directly into the unified chat timeline & `lead_activities` (`call_logged`).
 */
export async function logLeadCallOutcomeAction(
  rawInput: unknown
): Promise<OmnichannelActionResult> {
  const parsed = LogCallOutcomeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid call log payload.",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const outcomeLabel = CALL_OUTCOME_LABELS[data.outcome as CallOutcome];
  const body = data.notes
    ? `${outcomeLabel} — ${data.notes}`
    : `Outbound call • ${outcomeLabel}`;
  const nowIso = new Date().toISOString();

  const details: Record<string, unknown> = {
    channel: "call",
    direction: "outbound",
    phone: data.phone || "",
    outcome: data.outcome,
    note: body,
  };

  let persistedId = `call-${Date.now()}`;
  let persistedAt = nowIso;

  if (UUID_REGEX.test(data.leadId) && process.env.NODE_ENV !== "test") {
    const admin = createServiceRoleClient();
    if (admin) {
      const { data: inserted } = await admin
        .from("lead_activities")
        .insert({
          dealership_id: data.dealershipId,
          lead_id: data.leadId,
          user_id:
            rbac.context?.userId && UUID_REGEX.test(rbac.context.userId)
              ? rbac.context.userId
              : null,
          activity_type: "call_logged",
          details,
        })
        .select("id, created_at")
        .single();

      if (inserted?.id) {
        persistedId = String(inserted.id);
        persistedAt = String(inserted.created_at || nowIso);
      }
    }
  }

  return {
    success: true,
    message: {
      id: persistedId,
      channel: "call",
      direction: "system",
      outcome: data.outcome as CallOutcome,
      body,
      status: "logged",
      createdAt: persistedAt,
      timestampLabel: formatChatTimestamp(persistedAt),
    },
    activity: {
      id: persistedId,
      activityType: "call_logged",
      details,
      createdAt: persistedAt,
    },
  };
}

/**
 * Server Action: Simulate receiving an inbound client email reply into the CRM thread
 * so staff can test two-way email rendering & activity logging directly from the Chat tab.
 */
export async function simulateInboundEmailReplyAction(
  rawInput: unknown
): Promise<OmnichannelActionResult> {
  const parsed = SimulateInboundEmailSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid inbound email payload.",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const nowIso = new Date().toISOString();
  const details: Record<string, unknown> = {
    channel: "email",
    direction: "inbound",
    fromEmail: data.fromEmail.toLowerCase(),
    fromName: data.fromName,
    subject: data.subject,
    body: data.body,
    note: `Inbound email from ${data.fromName} (${data.fromEmail}): ${data.subject}`,
    simulated: true,
  };

  let persistedId = `email-in-${Date.now()}`;
  let persistedAt = nowIso;

  if (UUID_REGEX.test(data.leadId) && process.env.NODE_ENV !== "test") {
    const admin = createServiceRoleClient();
    if (admin) {
      const { data: inserted } = await admin
        .from("lead_activities")
        .insert({
          dealership_id: data.dealershipId,
          lead_id: data.leadId,
          activity_type: "note",
          details,
        })
        .select("id, created_at")
        .single();

      if (inserted?.id) {
        persistedId = String(inserted.id);
        persistedAt = String(inserted.created_at || nowIso);
      }
    }
  }

  return {
    success: true,
    message: {
      id: persistedId,
      channel: "email",
      direction: "inbound",
      subject: data.subject,
      fromEmail: data.fromEmail.toLowerCase(),
      body: data.body,
      status: "received",
      createdAt: persistedAt,
      timestampLabel: formatChatTimestamp(persistedAt),
    },
    activity: {
      id: persistedId,
      activityType: "note",
      details,
      createdAt: persistedAt,
    },
  };
}

/**
 * Server Action: Send a CRM staff reply directly to a buyer's Storefront Live Chat thread.
 * Enforces RBAC (`owner | admin | manager | sales`) and multi-tenant `dealership_id` scoping.
 */
export async function sendLeadLiveChatReplyAction(
  rawInput: unknown
): Promise<OmnichannelActionResult> {
  const parsed = SendLiveChatReplySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid live chat reply.",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const senderName =
    data.senderName?.trim() ||
    rbac.context?.userName?.trim() ||
    rbac.context?.dealershipName?.trim() ||
    "Dealership Team";

  const nowIso = new Date().toISOString();
  const details: Record<string, unknown> = {
    channel: "web_chat",
    direction: "outbound",
    senderName,
    body: data.body,
    note: `Live Chat reply (${senderName}): ${data.body}`,
  };

  let persistedId = `webchat-${Date.now()}`;
  let persistedAt = nowIso;

  if (UUID_REGEX.test(data.leadId) && process.env.NODE_ENV !== "test") {
    const admin = createServiceRoleClient();
    if (admin) {
      const { data: inserted } = await admin
        .from("lead_activities")
        .insert({
          dealership_id: data.dealershipId,
          lead_id: data.leadId,
          user_id:
            rbac.context?.userId && UUID_REGEX.test(rbac.context.userId)
              ? rbac.context.userId
              : null,
          activity_type: "note",
          details,
        })
        .select("id, created_at")
        .single();

      if (inserted?.id) {
        persistedId = String(inserted.id);
        persistedAt = String(inserted.created_at || nowIso);
      }

      await admin
        .from("leads")
        .update({ updated_at: nowIso })
        .eq("id", data.leadId)
        .eq("dealership_id", data.dealershipId);
    }
  }

  return {
    success: true,
    message: {
      id: persistedId,
      channel: "web_chat",
      direction: "outbound",
      senderName,
      body: data.body,
      status: "sent",
      createdAt: persistedAt,
      timestampLabel: formatChatTimestamp(persistedAt),
    },
    activity: {
      id: persistedId,
      activityType: "note",
      details,
      createdAt: persistedAt,
    },
  };
}
