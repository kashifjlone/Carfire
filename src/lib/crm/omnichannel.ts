import type { LeadActivityEntry } from "@/lib/crm/actions";
import type { SmsMessage } from "@/lib/crm/sms";
import { extractChatAttachments, type ChatAttachment } from "@/lib/crm/attachments";

export type ChatChannel =
  | "web_chat"
  | "sms"
  | "whatsapp"
  | "email"
  | "messenger"
  | "instagram"
  | "call";
export type ComposerChannel =
  | "web_chat"
  | "sms"
  | "whatsapp"
  | "email"
  | "messenger"
  | "instagram";
export type CallOutcome = "answered" | "no_answer" | "voicemail" | "callback_requested";

export interface UnifiedChatMessage {
  id: string;
  channel: ChatChannel;
  direction: "outbound" | "inbound" | "system";
  body: string;
  attachments?: ChatAttachment[];
  subject?: string;
  fromEmail?: string;
  senderName?: string;
  outcome?: CallOutcome;
  status?: string;
  createdAt: string;
  timestampLabel: string;
}

export interface QuickReplyTemplate {
  id: string;
  label: string;
  subject: string;
  body: string;
}

export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  answered: "Answered",
  no_answer: "No Answer",
  voicemail: "Left Voicemail",
  callback_requested: "Callback Requested",
};

/**
 * Formats an ISO timestamp for compact chat display.
 */
export function formatChatTimestamp(isoOrLabel: string): string {
  const date = new Date(isoOrLabel);
  if (Number.isNaN(date.getTime())) return isoOrLabel;
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString("en-AU", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return date.toLocaleString("en-AU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Builds an Australian WhatsApp deep-link (`wa.me`) using custom composed text.
 * Returns null if the phone number has fewer than 6 digits.
 */
export function buildWhatsAppLaunchUrl(
  rawPhone: string | null | undefined,
  message: string
): string | null {
  const digits = (rawPhone || "").replace(/\D/g, "");
  if (digits.length < 6) return null;
  const intl = digits.startsWith("0") ? `61${digits.slice(1)}` : digits;
  const trimmed = message.trim();
  return trimmed
    ? `https://wa.me/${intl}?text=${encodeURIComponent(trimmed)}`
    : `https://wa.me/${intl}`;
}

/**
 * Shared Australian dealership quick-reply templates usable across SMS, WhatsApp & Email.
 */
export function buildQuickReplyTemplates(params: {
  buyerName: string;
  vehicleTitle?: string | null;
  dealershipName?: string | null;
}): QuickReplyTemplate[] {
  const firstName = params.buyerName.trim().split(/\s+/)[0] || "there";
  const car = params.vehicleTitle?.trim() || "the vehicle you enquired about";
  const dealer = params.dealershipName?.trim() || "our dealership";

  return [
    {
      id: "available",
      label: "Still Available",
      subject: `Re: ${params.vehicleTitle?.trim() || "Your Vehicle Enquiry"} — Still Available`,
      body: `Hi ${firstName}, yes the ${car} is still available at ${dealer}! Would you like to pop in for an inspection or test drive?`,
    },
    {
      id: "test_drive",
      label: "Book Test Drive",
      subject: `Test Drive Booking — ${params.vehicleTitle?.trim() || dealer}`,
      body: `Hi ${firstName}, thanks for your enquiry on the ${car} at ${dealer}. What day and time suits you best for a test drive?`,
    },
    {
      id: "location",
      label: "Showroom Hours",
      subject: `Visit ${dealer} — Inspection Details`,
      body: `Hi ${firstName}, we'd love to show you the ${car}. We're open Mon–Sat 9am–5:30pm at ${dealer}. Reply here and we'll have it parked out front for you!`,
    },
    {
      id: "followup",
      label: "Follow-Up",
      subject: `Checking in on the ${params.vehicleTitle?.trim() || "vehicle"}`,
      body: `Hi ${firstName}, just checking in to see if you had any questions about the ${car} or drive-away pricing at ${dealer}? Happy to help!`,
    },
  ];
}

/**
 * Converts persisted CRM lead_activities + in-memory SMS messages into a single
 * chronological Unified Omnichannel Chat timeline (oldest -> newest).
 */
export function mapActivitiesToUnifiedTimeline(
  activities: LeadActivityEntry[],
  fallbackSmsThread: SmsMessage[] = []
): UnifiedChatMessage[] {
  const items: UnifiedChatMessage[] = [];
  const seenSmsBodies = new Set<string>();

  for (const act of activities) {
    const details = act.details || {};
    const channelHint = typeof details.channel === "string" ? details.channel : undefined;

    if (channelHint === "messenger" || channelHint === "instagram") {
      const body = String(details.body || "").trim();
      const attachments = extractChatAttachments(details.attachments);
      if (!body && attachments.length === 0) continue;
      const direction = details.direction === "outbound" ? "outbound" : "inbound";
      const senderName =
        typeof details.senderName === "string" && details.senderName.trim()
          ? details.senderName.trim()
          : undefined;
      items.push({
        id: act.id,
        channel: channelHint,
        direction,
        senderName,
        body,
        ...(attachments.length > 0 ? { attachments } : {}),
        status: direction === "inbound" ? "received" : "sent",
        createdAt: act.createdAt,
        timestampLabel: formatChatTimestamp(act.createdAt),
      });
      continue;
    }

    if (channelHint === "web_chat") {
      const body = String(details.body || "").trim();
      const attachments = extractChatAttachments(details.attachments);
      if (!body && attachments.length === 0) continue;
      const direction = details.direction === "outbound" ? "outbound" : "inbound";
      const senderName =
        typeof details.senderName === "string" && details.senderName.trim()
          ? details.senderName.trim()
          : undefined;
      items.push({
        id: act.id,
        channel: "web_chat",
        direction,
        senderName,
        body,
        ...(attachments.length > 0 ? { attachments } : {}),
        status: direction === "inbound" ? "received" : "sent",
        createdAt: act.createdAt,
        timestampLabel: formatChatTimestamp(act.createdAt),
      });
      continue;
    }

    if (channelHint === "sms") {
      const body = String(details.body || "").trim();
      const attachments = extractChatAttachments(details.attachments);
      if (!body && attachments.length === 0) continue;
      const direction = details.direction === "inbound" ? "inbound" : "outbound";
      seenSmsBodies.add(`${direction}:${body}`);
      items.push({
        id: act.id,
        channel: "sms",
        direction,
        body,
        ...(attachments.length > 0 ? { attachments } : {}),
        status: direction === "inbound" ? "received" : "sent",
        createdAt: act.createdAt,
        timestampLabel: formatChatTimestamp(act.createdAt),
      });
      continue;
    }

    if (channelHint === "email" || act.activityType === "email_sent") {
      // Skip internal automated staff-notification alerts that are not buyer chat messages
      const rawNote = typeof details.note === "string" ? details.note : "";
      if (
        channelHint !== "email" &&
        !details.toEmail &&
        !details.fromEmail &&
        rawNote.startsWith("Automated email alert sent")
      ) {
        continue;
      }

      const body = String(details.body || details.note || "").trim();
      const attachments = extractChatAttachments(details.attachments);
      const subject = typeof details.subject === "string" ? details.subject : undefined;
      const fromEmail = typeof details.fromEmail === "string" ? details.fromEmail : undefined;
      if (!body && !subject && attachments.length === 0) continue;
      const direction = details.direction === "inbound" ? "inbound" : "outbound";
      items.push({
        id: act.id,
        channel: "email",
        direction,
        subject,
        fromEmail,
        body,
        ...(attachments.length > 0 ? { attachments } : {}),
        status:
          direction === "inbound"
            ? "received"
            : typeof details.mode === "string"
            ? details.mode
            : "sent",
        createdAt: act.createdAt,
        timestampLabel: formatChatTimestamp(act.createdAt),
      });
      continue;
    }

    if (act.activityType === "whatsapp_click" || channelHint === "whatsapp") {
      const body = String(details.body || details.note || "Opened WhatsApp chat").trim();
      const attachments = extractChatAttachments(details.attachments);
      const direction = details.direction === "inbound" ? "inbound" : "outbound";
      const senderName =
        typeof details.senderName === "string" && details.senderName.trim()
          ? details.senderName.trim()
          : undefined;
      const status =
        direction === "inbound"
          ? "received"
          : details.mode === "cloud_api"
          ? "cloud_api"
          : "opened_whatsapp";
      items.push({
        id: act.id,
        channel: "whatsapp",
        direction,
        senderName,
        body,
        ...(attachments.length > 0 ? { attachments } : {}),
        status,
        createdAt: act.createdAt,
        timestampLabel: formatChatTimestamp(act.createdAt),
      });
      continue;
    }

    if (act.activityType === "call_logged" || channelHint === "call") {
      const rawOutcome = typeof details.outcome === "string" ? details.outcome : undefined;
      const outcome =
        rawOutcome && rawOutcome in CALL_OUTCOME_LABELS
          ? (rawOutcome as CallOutcome)
          : undefined;
      const note = String(details.note || details.body || "").trim();
      const body = note || (outcome ? `Call ${CALL_OUTCOME_LABELS[outcome]}` : "Call logged");
      items.push({
        id: act.id,
        channel: "call",
        direction: "system",
        outcome,
        body,
        status: "logged",
        createdAt: act.createdAt,
        timestampLabel: formatChatTimestamp(act.createdAt),
      });
    }
  }

  // Merge any in-memory SMS messages (for demo/non-UUID leads) not already in activities
  for (const sms of fallbackSmsThread) {
    const key = `${sms.direction}:${sms.body.trim()}`;
    if (seenSmsBodies.has(key)) continue;
    seenSmsBodies.add(key);
    items.push({
      id: sms.id,
      channel: "sms",
      direction: sms.direction,
      body: sms.body,
      status: sms.status,
      createdAt: new Date().toISOString(),
      timestampLabel: sms.timestamp,
    });
  }

  return items.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
    return ta - tb;
  });
}
