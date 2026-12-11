import { createServiceRoleClient } from "@/lib/supabase/admin";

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

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    Promise.resolve(
      admin.from("outbound_message_logs").insert({
        dealership_id: entry.dealershipId,
        channel: entry.channel,
        recipient_name: entry.recipientName,
        recipient_address: entry.recipientAddress,
        subject_or_vehicle: entry.subjectOrVehicle,
        body: entry.body,
        status: entry.status,
      })
    ).catch(() => {
      // Non-blocking audit log
    });
  }

  return record;
}

export function listTenantMessages(dealershipId: string): OutboundMessageRecord[] {
  return getStore().filter((m) => m.dealershipId === dealershipId);
}

export async function fetchTenantMessages(
  dealershipId: string
): Promise<OutboundMessageRecord[]> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("outbound_message_logs")
        .select("*")
        .eq("dealership_id", dealershipId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (!error && data && data.length > 0) {
        return data.map((r: Record<string, unknown>) => ({
          id: String(r.id),
          dealershipId: String(r.dealership_id),
          channel: (r.channel as MessageChannel) || "sms",
          recipientName: String(r.recipient_name),
          recipientAddress: String(r.recipient_address),
          subjectOrVehicle: String(r.subject_or_vehicle || ""),
          body: String(r.body),
          status: (r.status as "sent" | "queued" | "blocked") || "sent",
          createdAt: String(r.created_at),
        }));
      }
    } catch {
      // Fallback to in-memory
    }
  }
  return listTenantMessages(dealershipId);
}
