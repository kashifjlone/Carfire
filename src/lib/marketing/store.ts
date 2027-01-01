import { createServiceRoleClient } from "@/lib/supabase/admin";
import { markPhoneOptedOut } from "@/lib/crm/sms";
import {
  normalizeOptOutRecipient,
  type AudienceFilter,
  type BroadcastChannel,
  type MarketingCampaignRecord,
  type MarketingOptOutRecord,
  type OptOutSource,
} from "./campaigns";

const globalMarketingStore = globalThis as unknown as {
  marketingCampaigns?: MarketingCampaignRecord[];
  marketingOptOuts?: MarketingOptOutRecord[];
};

function getCampaignStore(): MarketingCampaignRecord[] {
  if (!globalMarketingStore.marketingCampaigns) {
    globalMarketingStore.marketingCampaigns = [];
  }
  return globalMarketingStore.marketingCampaigns;
}

function getOptOutStore(): MarketingOptOutRecord[] {
  if (!globalMarketingStore.marketingOptOuts) {
    globalMarketingStore.marketingOptOuts = [];
  }
  return globalMarketingStore.marketingOptOuts;
}

export async function recordMarketingOptOut(params: {
  dealershipId: string;
  channel: BroadcastChannel;
  recipient: string;
  source: OptOutSource;
  reason?: string;
}): Promise<{ success: boolean; normalized?: string; error?: string }> {
  const normalized = normalizeOptOutRecipient(params.channel, params.recipient);
  if (!normalized) {
    return {
      success: false,
      error:
        params.channel === "email"
          ? "Please enter a valid email address."
          : "Please enter a valid Australian mobile number (e.g. 0412 345 678).",
    };
  }

  if (params.channel === "sms") {
    markPhoneOptedOut(normalized);
  }

  const store = getOptOutStore();
  const existsLocal = store.some(
    (r) =>
      r.dealershipId === params.dealershipId &&
      r.channel === params.channel &&
      r.recipient === normalized
  );
  if (!existsLocal) {
    store.unshift({
      id: `optout-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dealershipId: params.dealershipId,
      channel: params.channel,
      recipient: normalized,
      reason: params.reason || null,
      source: params.source,
      createdAt: new Date().toISOString(),
    });
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      await admin.from("marketing_unsubscribes").upsert(
        {
          dealership_id: params.dealershipId,
          channel: params.channel,
          recipient: normalized,
          source: params.source,
          reason: params.reason?.trim() || null,
        },
        { onConflict: "dealership_id,channel,recipient" }
      );
    } catch {
      // In-memory store preserved if migration not yet applied
    }
  }

  return { success: true, normalized };
}

export async function removeMarketingOptOut(params: {
  dealershipId: string;
  channel: BroadcastChannel;
  recipient: string;
}): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeOptOutRecipient(params.channel, params.recipient);
  if (!normalized) {
    return { success: false, error: "Invalid recipient address." };
  }

  globalMarketingStore.marketingOptOuts = getOptOutStore().filter(
    (r) =>
      !(
        r.dealershipId === params.dealershipId &&
        r.channel === params.channel &&
        r.recipient === normalized
      )
  );

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      await admin
        .from("marketing_unsubscribes")
        .delete()
        .eq("dealership_id", params.dealershipId)
        .eq("channel", params.channel)
        .eq("recipient", normalized);
    } catch {
      // Ignore if table missing
    }
  }

  return { success: true };
}

export async function listMarketingOptOuts(
  dealershipId: string,
  channel: BroadcastChannel
): Promise<MarketingOptOutRecord[]> {
  const local = getOptOutStore().filter(
    (r) => r.dealershipId === dealershipId && r.channel === channel
  );

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return local;
  }

  try {
    const { data, error } = await admin
      .from("marketing_unsubscribes")
      .select("id, dealership_id, channel, recipient, reason, source, created_at")
      .eq("dealership_id", dealershipId)
      .eq("channel", channel)
      .order("created_at", { ascending: false })
      .limit(500);

    if (error || !data) return local;

    const merged = new Map<string, MarketingOptOutRecord>();
    for (const row of data) {
      const recipient = String(row.recipient);
      merged.set(recipient, {
        id: String(row.id),
        dealershipId: String(row.dealership_id),
        channel: (row.channel as BroadcastChannel) || channel,
        recipient,
        reason: row.reason ? String(row.reason) : null,
        source: (row.source as OptOutSource) || "link",
        createdAt: String(row.created_at),
      });
    }
    for (const item of local) {
      if (!merged.has(item.recipient)) merged.set(item.recipient, item);
    }
    return [...merged.values()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return local;
  }
}

export async function isRecipientOptedOut(
  dealershipId: string,
  channel: BroadcastChannel,
  rawRecipient: string
): Promise<boolean> {
  const normalized = normalizeOptOutRecipient(channel, rawRecipient);
  if (!normalized) return false;

  const list = await listMarketingOptOuts(dealershipId, channel);
  return list.some((r) => r.recipient === normalized);
}

export async function persistMarketingCampaign(params: {
  dealershipId: string;
  channel: BroadcastChannel;
  name: string;
  subject?: string | null;
  body: string;
  vehicleId?: string | null;
  audienceFilter: AudienceFilter;
  totalRecipients: number;
  sentCount: number;
  skippedOptOut: number;
  failedCount: number;
  status: MarketingCampaignRecord["status"];
  mode: "live" | "sandbox";
  createdBy?: string | null;
  recipients: Array<{
    name: string;
    address: string;
    status: "sent" | "sandbox" | "skipped_opt_out" | "failed";
    error?: string;
  }>;
}): Promise<MarketingCampaignRecord> {
  const nowIso = new Date().toISOString();
  const fallbackRecord: MarketingCampaignRecord = {
    id: `camp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dealershipId: params.dealershipId,
    channel: params.channel,
    name: params.name,
    subject: params.subject ?? null,
    body: params.body,
    vehicleId: params.vehicleId ?? null,
    audienceFilter: params.audienceFilter,
    totalRecipients: params.totalRecipients,
    sentCount: params.sentCount,
    skippedOptOut: params.skippedOptOut,
    failedCount: params.failedCount,
    status: params.status,
    mode: params.mode,
    sentAt: nowIso,
    createdAt: nowIso,
  };

  getCampaignStore().unshift(fallbackRecord);

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return fallbackRecord;
  }

  try {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const safeVehicleId =
      params.vehicleId && UUID_REGEX.test(params.vehicleId) ? params.vehicleId : null;
    const safeCreatedBy =
      params.createdBy && UUID_REGEX.test(params.createdBy) ? params.createdBy : null;

    const { data, error } = await admin
      .from("marketing_campaigns")
      .insert({
        dealership_id: params.dealershipId,
        channel: params.channel,
        name: params.name,
        subject: params.subject ?? null,
        body: params.body,
        vehicle_id: safeVehicleId,
        audience_filter: params.audienceFilter,
        total_recipients: params.totalRecipients,
        sent_count: params.sentCount,
        skipped_opt_out: params.skippedOptOut,
        failed_count: params.failedCount,
        status: params.status,
        mode: params.mode,
        created_by: safeCreatedBy,
        sent_at: nowIso,
      })
      .select("id, created_at, sent_at")
      .single();

    if (!error && data?.id) {
      const campaignId = String(data.id);
      fallbackRecord.id = campaignId;
      fallbackRecord.createdAt = String(data.created_at || nowIso);
      fallbackRecord.sentAt = String(data.sent_at || nowIso);

      if (params.recipients.length > 0) {
        await admin.from("marketing_campaign_recipients").insert(
          params.recipients.map((r) => ({
            dealership_id: params.dealershipId,
            campaign_id: campaignId,
            recipient_name: r.name,
            recipient_address: r.address,
            status: r.status,
            error: r.error || null,
          }))
        );
      }
    }
  } catch {
    // Non-blocking fallback to in-memory record
  }

  return fallbackRecord;
}

export async function fetchMarketingCampaigns(
  dealershipId: string,
  channel: BroadcastChannel
): Promise<MarketingCampaignRecord[]> {
  const local = getCampaignStore().filter(
    (c) => c.dealershipId === dealershipId && c.channel === channel
  );

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return local;
  }

  try {
    const { data, error } = await admin
      .from("marketing_campaigns")
      .select("*")
      .eq("dealership_id", dealershipId)
      .eq("channel", channel)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error || !data) return local;

    const merged = new Map<string, MarketingCampaignRecord>();
    for (const r of data as Record<string, unknown>[]) {
      const id = String(r.id);
      merged.set(id, {
        id,
        dealershipId: String(r.dealership_id),
        channel: (r.channel as BroadcastChannel) || channel,
        name: String(r.name),
        subject: r.subject ? String(r.subject) : null,
        body: String(r.body),
        vehicleId: r.vehicle_id ? String(r.vehicle_id) : null,
        audienceFilter:
          r.audience_filter && typeof r.audience_filter === "object"
            ? (r.audience_filter as AudienceFilter)
            : {},
        totalRecipients: Number(r.total_recipients || 0),
        sentCount: Number(r.sent_count || 0),
        skippedOptOut: Number(r.skipped_opt_out || 0),
        failedCount: Number(r.failed_count || 0),
        status: (r.status as MarketingCampaignRecord["status"]) || "sent",
        mode: (r.mode as "live" | "sandbox") || "sandbox",
        sentAt: r.sent_at ? String(r.sent_at) : null,
        createdAt: String(r.created_at),
      });
    }
    for (const item of local) {
      if (!merged.has(item.id)) merged.set(item.id, item);
    }
    return [...merged.values()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return local;
  }
}
