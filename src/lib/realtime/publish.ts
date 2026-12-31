import {
  deriveBuyerRealtimeTopic,
  deriveDealerRealtimeTopic,
  isRealtimeServerConfigured,
} from "./topics";

export type RealtimeEventName = "new_lead" | "lead_activity" | "voice_signal";

export interface RealtimeBroadcastPayload {
  event: RealtimeEventName;
  leadId?: string;
  channel?: string;
  source?: string;
  callId?: string;
  voiceState?: string;
  initiator?: "buyer" | "dealer";
  at: string;
}

export interface RealtimeBroadcastMessage {
  topic: string;
  event: RealtimeEventName;
  payload: RealtimeBroadcastPayload;
}

/**
 * Pure helper to build a batch of Supabase Realtime REST broadcast messages.
 * Payloads are intentionally thin invalidation pings containing zero PII or secrets.
 */
export function buildRealtimeBroadcastBody(messages: RealtimeBroadcastMessage[]): {
  messages: RealtimeBroadcastMessage[];
} {
  return {
    messages: messages.filter((m) => Boolean(m.topic && m.event)),
  };
}

/**
 * Stateless fire-and-forget publisher using Supabase Realtime HTTP Broadcast API:
 * `POST /realtime/v1/api/broadcast`
 *
 * - Zero persistent WebSockets inside serverless functions
 * - Zero Postgres RLS/WAL overhead per event (ideal for Free Tier & Oracle OCI)
 * - Short 1.5s abort timeout so callers are never stalled
 */
export async function publishRealtimeEvents(
  messages: RealtimeBroadcastMessage[]
): Promise<boolean> {
  if (process.env.NODE_ENV === "test") return false;
  if (!isRealtimeServerConfigured()) return false;

  const body = buildRealtimeBroadcastBody(messages);
  if (body.messages.length === 0) return false;

  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);

  try {
    const res = await fetch(`${baseUrl}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    return res.ok;
  } catch {
    // Non-blocking: fallback polling guarantees eventual consistency
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export function broadcastNewLead(params: {
  dealershipId: string;
  leadId?: string;
  source?: string;
}): Promise<boolean> {
  const topic = deriveDealerRealtimeTopic(params.dealershipId);
  if (!topic) return Promise.resolve(false);
  return publishRealtimeEvents([
    {
      topic,
      event: "new_lead",
      payload: {
        event: "new_lead",
        leadId: params.leadId,
        source: params.source,
        at: new Date().toISOString(),
      },
    },
  ]);
}

export function broadcastLeadActivity(params: {
  dealershipId: string;
  leadId: string;
  channel?: string;
}): Promise<boolean> {
  const at = new Date().toISOString();
  const dealerTopic = deriveDealerRealtimeTopic(params.dealershipId);
  const messages: RealtimeBroadcastMessage[] = [];

  if (dealerTopic) {
    messages.push({
      topic: dealerTopic,
      event: "lead_activity",
      payload: {
        event: "lead_activity",
        leadId: params.leadId,
        channel: params.channel,
        at,
      },
    });
  }

  // Only storefront web_chat buyers listen on buyer topics
  if (params.channel === "web_chat") {
    const buyerTopic = deriveBuyerRealtimeTopic(params.dealershipId, params.leadId);
    if (buyerTopic) {
      messages.push({
        topic: buyerTopic,
        event: "lead_activity",
        payload: {
          event: "lead_activity",
          leadId: params.leadId,
          channel: params.channel,
          at,
        },
      });
    }
  }

  return publishRealtimeEvents(messages);
}

export function broadcastVoiceSignal(params: {
  dealershipId: string;
  leadId: string;
  callId: string;
  voiceState: string;
  initiator?: "buyer" | "dealer";
}): Promise<boolean> {
  const at = new Date().toISOString();
  const dealerTopic = deriveDealerRealtimeTopic(params.dealershipId);
  const buyerTopic = deriveBuyerRealtimeTopic(params.dealershipId, params.leadId);
  const payload: RealtimeBroadcastPayload = {
    event: "voice_signal",
    leadId: params.leadId,
    callId: params.callId,
    voiceState: params.voiceState,
    initiator: params.initiator,
    at,
  };

  const messages: RealtimeBroadcastMessage[] = [];
  if (dealerTopic) {
    messages.push({ topic: dealerTopic, event: "voice_signal", payload });
  }
  if (buyerTopic) {
    messages.push({ topic: buyerTopic, event: "voice_signal", payload });
  }

  return publishRealtimeEvents(messages);
}
