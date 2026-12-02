"use server";

import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  appendSmsMessage,
  appendSpamActFooter,
  getSmsThread,
  isPhoneOptedOut,
  isSmsOptOutKeyword,
  markPhoneOptedOut,
  normaliseAuMobileToE164,
  type SmsMessage,
} from "./sms";

const SendSmsSchema = z.object({
  leadId: z.string().min(1),
  toPhone: z.string().min(8),
  message: z.string().min(2, "Message cannot be empty").max(480, "SMS exceeds 480 characters"),
});

export interface SmsActionResult {
  success: boolean;
  error?: string;
  optedOut?: boolean;
  thread?: SmsMessage[];
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function persistSmsActivityToDb(params: {
  leadId: string;
  direction: "outbound" | "inbound";
  phoneE164: string;
  body: string;
  optedOut?: boolean;
}) {
  if (!UUID_REGEX.test(params.leadId) || process.env.NODE_ENV === "test") return;
  const admin = createServiceRoleClient();
  if (!admin) return;

  try {
    const { data: lead } = await admin
      .from("leads")
      .select("dealership_id")
      .eq("id", params.leadId)
      .maybeSingle();

    if (lead?.dealership_id) {
      await admin.from("lead_activities").insert({
        dealership_id: lead.dealership_id,
        lead_id: params.leadId,
        activity_type: "note",
        details: {
          channel: "sms",
          direction: params.direction,
          phoneE164: params.phoneE164,
          body: params.body,
          optedOut: Boolean(params.optedOut),
        },
      });
    }
  } catch {
    // Non-blocking DB activity log
  }
}

export async function getLeadSmsThreadAction(leadId: string, rawPhone?: string): Promise<SmsActionResult> {
  const phoneE164 = rawPhone ? normaliseAuMobileToE164(rawPhone) : null;
  let thread = getSmsThread(leadId);
  let dbOptedOut = false;

  if (UUID_REGEX.test(leadId) && process.env.NODE_ENV !== "test") {
    const admin = createServiceRoleClient();
    if (admin) {
      try {
        const { data: rows } = await admin
          .from("lead_activities")
          .select("id, details, created_at")
          .eq("lead_id", leadId)
          .order("created_at", { ascending: true });

        if (rows && rows.length > 0) {
          const smsRows = rows
            .map((r) => ({ id: r.id, createdAt: r.created_at, details: r.details as Record<string, unknown> }))
            .filter((r) => r.details?.channel === "sms");

          if (smsRows.length > 0) {
            thread = smsRows.map((r) => ({
              id: String(r.id),
              leadId,
              direction: r.details.direction === "inbound" ? "inbound" : "outbound",
              phoneE164: String(r.details.phoneE164 || phoneE164 || ""),
              body: String(r.details.body || ""),
              timestamp: new Date(String(r.createdAt)).toLocaleTimeString("en-AU", {
                hour: "2-digit",
                minute: "2-digit",
              }),
              status: r.details.direction === "inbound" ? "received" : "sent",
            }));
            dbOptedOut = smsRows.some((r) => Boolean(r.details.optedOut));
          }
        }
      } catch {
        // Fallback to in-memory thread
      }
    }
  }

  return {
    success: true,
    optedOut: dbOptedOut || (phoneE164 ? isPhoneOptedOut(phoneE164) : false),
    thread,
  };
}

export async function sendLeadSmsAction(rawInput: unknown): Promise<SmsActionResult> {
  const parsed = SendSmsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid SMS payload",
    };
  }

  const { leadId, toPhone, message } = parsed.data;
  const phoneE164 = normaliseAuMobileToE164(toPhone);
  if (!phoneE164) {
    return {
      success: false,
      error: "Please provide a valid Australian mobile number (e.g. 0412 345 678).",
    };
  }

  if (isPhoneOptedOut(phoneE164)) {
    return {
      success: false,
      optedOut: true,
      error: `Blocked by Spam Act 2003: ${phoneE164} has opted out via STOP.`,
      thread: getSmsThread(leadId),
    };
  }

  const compliantBody = appendSpamActFooter(message);

  // Live Twilio AU REST dispatch when credentials are configured
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_FROM_NUMBER;

  if (
    twilioSid &&
    twilioToken &&
    twilioFrom &&
    !twilioSid.includes("mock") &&
    !twilioSid.includes("your_")
  ) {
    try {
      const form = new URLSearchParams({
        To: phoneE164,
        From: twilioFrom,
        Body: compliantBody,
      });
      await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      });
    } catch {
      // Preserve thread recording even if network call fails
    }
  }

  appendSmsMessage({
    id: `sms-out-${Date.now()}`,
    leadId,
    direction: "outbound",
    phoneE164,
    body: compliantBody,
    timestamp: new Date().toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" }),
    status: "sent",
  });

  await persistSmsActivityToDb({
    leadId,
    direction: "outbound",
    phoneE164,
    body: compliantBody,
  });

  return {
    success: true,
    optedOut: false,
    thread: getSmsThread(leadId),
  };
}

export async function simulateInboundSmsReplyAction(params: {
  leadId: string;
  fromPhone: string;
  body: string;
}): Promise<SmsActionResult> {
  const phoneE164 = normaliseAuMobileToE164(params.fromPhone);
  if (!phoneE164) {
    return { success: false, error: "Invalid Australian mobile number." };
  }

  const trimmed = params.body.trim();
  if (!trimmed) {
    return { success: false, error: "Reply cannot be empty." };
  }

  appendSmsMessage({
    id: `sms-in-${Date.now()}`,
    leadId: params.leadId,
    direction: "inbound",
    phoneE164,
    body: trimmed,
    timestamp: new Date().toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" }),
    status: "received",
  });

  const isStop = isSmsOptOutKeyword(trimmed);
  if (isStop) {
    markPhoneOptedOut(phoneE164);
  }

  await persistSmsActivityToDb({
    leadId: params.leadId,
    direction: "inbound",
    phoneE164,
    body: trimmed,
    optedOut: isStop,
  });

  return {
    success: true,
    optedOut: isStop || isPhoneOptedOut(phoneE164),
    thread: getSmsThread(params.leadId),
  };
}
