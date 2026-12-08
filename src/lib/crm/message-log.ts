export type MessageChannel = "sms" | "whatsapp" | "email";

export interface OutboundMessageRecord {
  id: string;
  dealershipId: string;
  channel: MessageChannel;
  recipientName: string;
  recipientAddress: string;
  subjectOrVehicle: string;
  body: string;
  status: "sent" | "queued" | "blocked";
  createdAt: string;
}

const DEFAULT_DEALER_ID = "11111111-1111-1111-1111-111111111111";

const SEED_MESSAGES: OutboundMessageRecord[] = [
  {
    id: "msg-seed-1",
    dealershipId: DEFAULT_DEALER_ID,
    channel: "sms",
    recipientName: "Daniel Wilson",
    recipientAddress: "0412 345 678",
    subjectOrVehicle: "2022 Toyota RAV4 Hybrid",
    body: "Hi Daniel, thanks for your enquiry at Southern Auto Group! When would you like to book a test drive?",
    status: "sent",
    createdAt: "2026-12-07T02:15:00Z",
  },
  {
    id: "msg-seed-2",
    dealershipId: DEFAULT_DEALER_ID,
    channel: "whatsapp",
    recipientName: "Michael Chang",
    recipientAddress: "0412 888 777",
    subjectOrVehicle: "Tax Invoice INV-2024-0412",
    body: "Thank you for your purchase with Southern Auto Group! Track your deal status via /track/INV-2024-0412.",
    status: "sent",
    createdAt: "2026-12-07T05:40:00Z",
  },
];

const globalForMessages = globalThis as unknown as {
  outboundMessageLog?: OutboundMessageRecord[];
};

function getStore(): OutboundMessageRecord[] {
  if (!globalForMessages.outboundMessageLog) {
    globalForMessages.outboundMessageLog = [...SEED_MESSAGES];
  }
  return globalForMessages.outboundMessageLog;
}

export function logOutboundMessage(
  entry: Omit<OutboundMessageRecord, "id" | "createdAt">
): OutboundMessageRecord {
  const record: OutboundMessageRecord = {
    ...entry,
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  getStore().unshift(record);
  return record;
}

export function listTenantMessages(dealershipId: string): OutboundMessageRecord[] {
  return getStore().filter((m) => m.dealershipId === dealershipId);
}
