export interface SmsMessage {
  id: string;
  leadId: string;
  direction: "outbound" | "inbound";
  phoneE164: string;
  body: string;
  timestamp: string;
  status: "sent" | "delivered" | "received" | "blocked_opt_out";
}

const STOP_KEYWORDS = new Set(["stop", "unsubscribe", "cancel", "optout", "opt out", "end"]);

/**
 * Normalises an Australian mobile number (`0412 345 678` or `+61412345678`) to E.164 (`+61412345678`).
 * Returns null if not a valid Australian mobile number.
 */
export function normaliseAuMobileToE164(rawPhone: string): string | null {
  const cleaned = rawPhone.replace(/[\s()-]/g, "").trim();
  if (/^04\d{8}$/.test(cleaned)) {
    return `+61${cleaned.slice(1)}`;
  }
  if (/^\+614\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^614\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}

/**
 * Detects Australian Spam Act 2003 opt-out keywords (STOP, UNSUBSCRIBE, etc.).
 */
export function isSmsOptOutKeyword(messageBody: string): boolean {
  const normalised = messageBody.trim().toLowerCase().replace(/[.!?,]/g, "");
  return STOP_KEYWORDS.has(normalised);
}

/**
 * Ensures outbound commercial/lead SMS messages include a clear Spam Act opt-out notice.
 */
export function appendSpamActFooter(body: string): string {
  const trimmed = body.trim();
  if (/reply\s+stop/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}\n\nReply STOP to opt out.`;
}

const globalSmsStore = globalThis as unknown as {
  smsThreads?: Record<string, SmsMessage[]>;
  smsOptedOutPhones?: Set<string>;
};

if (!globalSmsStore.smsThreads) {
  globalSmsStore.smsThreads = {
    "lead-1": [
      {
        id: "sms-init-1",
        leadId: "lead-1",
        direction: "outbound",
        phoneE164: "+61412888999",
        body: "Hi Daniel, thanks for enquiring on the 2021 Toyota RAV4 GXL AWD at Peninsula Motor Group! Are you free for a test drive this Saturday?\n\nReply STOP to opt out.",
        timestamp: "10:15 AM",
        status: "delivered",
      },
    ],
  };
}

if (!globalSmsStore.smsOptedOutPhones) {
  globalSmsStore.smsOptedOutPhones = new Set<string>();
}

export function isPhoneOptedOut(phoneE164: string): boolean {
  return Boolean(globalSmsStore.smsOptedOutPhones?.has(phoneE164));
}

export function markPhoneOptedOut(phoneE164: string): void {
  globalSmsStore.smsOptedOutPhones?.add(phoneE164);
}

export function getSmsThread(leadId: string): SmsMessage[] {
  return [...(globalSmsStore.smsThreads?.[leadId] || [])];
}

export function appendSmsMessage(msg: SmsMessage): void {
  if (!globalSmsStore.smsThreads) {
    globalSmsStore.smsThreads = {};
  }
  if (!globalSmsStore.smsThreads[msg.leadId]) {
    globalSmsStore.smsThreads[msg.leadId] = [];
  }
  globalSmsStore.smsThreads[msg.leadId].push(msg);
}
