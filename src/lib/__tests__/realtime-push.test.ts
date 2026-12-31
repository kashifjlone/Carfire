import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  deriveBuyerRealtimeTopic,
  deriveDealerRealtimeTopic,
  isRealtimeServerConfigured,
} from "@/lib/realtime/topics";
import {
  buildRealtimeBroadcastBody,
  broadcastLeadActivity,
  broadcastNewLead,
  broadcastVoiceSignal,
} from "@/lib/realtime/publish";

describe("Supabase Realtime Push Alerts & Opaque Topic Isolation", () => {
  const dealerA = "11111111-1111-1111-1111-111111111111";
  const dealerB = "22222222-2222-2222-2222-222222222222";
  const leadA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const leadB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("derives deterministic, opaque, tenant-isolated dealer topics without leaking raw UUIDs", () => {
    const tA1 = deriveDealerRealtimeTopic(dealerA);
    const tA2 = deriveDealerRealtimeTopic(dealerA);
    const tB = deriveDealerRealtimeTopic(dealerB);

    expect(tA1).toMatch(/^dealer_[0-9a-f]{24}$/);
    expect(tA1).toBe(tA2);
    expect(tA1).not.toBe(tB);
    expect(tA1).not.toContain(dealerA);
    expect(deriveDealerRealtimeTopic("")).toBe("");
  });

  it("derives strictly scoped buyer topics per (dealershipId, leadId) pair", () => {
    const buyerAA = deriveBuyerRealtimeTopic(dealerA, leadA);
    const buyerAB = deriveBuyerRealtimeTopic(dealerA, leadB);
    const buyerBA = deriveBuyerRealtimeTopic(dealerB, leadA);

    expect(buyerAA).toMatch(/^buyer_[0-9a-f]{24}$/);
    expect(buyerAA).not.toBe(buyerAB);
    expect(buyerAA).not.toBe(buyerBA);
    expect(buyerAA).not.toContain(dealerA);
    expect(buyerAA).not.toContain(leadA);
    expect(deriveBuyerRealtimeTopic(dealerA, "")).toBe("");
  });

  it("detects mock vs real Supabase server Realtime config accurately", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock-project.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "real-looking-key";
    expect(isRealtimeServerConfigured()).toBe(false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcxyz.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-key";
    expect(isRealtimeServerConfigured()).toBe(false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcxyz.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid";
    expect(isRealtimeServerConfigured()).toBe(true);
  });

  it("builds valid broadcast payloads and filters empty topics", () => {
    const built = buildRealtimeBroadcastBody([
      {
        topic: "dealer_abc",
        event: "new_lead",
        payload: { event: "new_lead", leadId: leadA, at: "2026-12-31T00:00:00Z" },
      },
      {
        topic: "",
        event: "lead_activity",
        payload: { event: "lead_activity", leadId: leadA, at: "2026-12-31T00:00:00Z" },
      },
    ]);

    expect(built.messages).toHaveLength(1);
    expect(built.messages[0].topic).toBe("dealer_abc");
    expect(built.messages[0].event).toBe("new_lead");
  });

  it("returns false safely in test mode without issuing external HTTP requests", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    expect(await broadcastNewLead({ dealershipId: dealerA, leadId: leadA })).toBe(false);
    expect(
      await broadcastLeadActivity({
        dealershipId: dealerA,
        leadId: leadA,
        channel: "web_chat",
      })
    ).toBe(false);
    expect(
      await broadcastVoiceSignal({
        dealershipId: dealerA,
        leadId: leadA,
        callId: "call-1",
        voiceState: "ringing",
      })
    ).toBe(false);

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
