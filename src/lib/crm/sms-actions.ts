"use server";

import { z } from "zod";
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

export async function getLeadSmsThreadAction(leadId: string, rawPhone?: string): Promise<SmsActionResult> {
  const phoneE164 = rawPhone ? normaliseAuMobileToE164(rawPhone) : null;
  return {
    success: true,
    optedOut: phoneE164 ? isPhoneOptedOut(phoneE164) : false,
    thread: getSmsThread(leadId),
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
  appendSmsMessage({
    id: `sms-out-${Date.now()}`,
    leadId,
    direction: "outbound",
    phoneE164,
    body: compliantBody,
    timestamp: new Date().toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" }),
    status: "sent",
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

  return {
    success: true,
    optedOut: isStop || isPhoneOptedOut(phoneE164),
    thread: getSmsThread(params.leadId),
  };
}
