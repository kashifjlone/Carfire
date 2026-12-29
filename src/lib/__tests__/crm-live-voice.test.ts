import { describe, expect, it } from "vitest";
import {
  buildFinalizedVoiceDetails,
  buildVoiceCallNote,
  extractVoiceSnapshot,
  formatVoiceDuration,
  isVoiceCallStaleRinging,
  mergeUniqueCandidates,
  VOICE_RING_TIMEOUT_MS,
  VoiceSignalRequestSchema,
} from "@/lib/crm/live-voice";

describe("CRM In-App Live Voice Call Helpers (WebRTC)", () => {
  it("formats call durations into MM:SS cleanly", () => {
    expect(formatVoiceDuration(0)).toBe("00:00");
    expect(formatVoiceDuration(9)).toBe("00:09");
    expect(formatVoiceDuration(74)).toBe("01:14");
    expect(formatVoiceDuration(605)).toBe("10:05");
    expect(formatVoiceDuration(-15)).toBe("00:00");
  });

  it("builds concise CRM timeline call notes for all states", () => {
    expect(
      buildVoiceCallNote({ initiator: "buyer", state: "ringing" })
    ).toBe("Live Voice Call (Inbound) • Ringing...");

    expect(
      buildVoiceCallNote({ initiator: "dealer", state: "ended", durationSeconds: 134 })
    ).toBe("Live Voice Call (Outbound) • Answered • 02:14");

    expect(
      buildVoiceCallNote({ initiator: "buyer", state: "missed" })
    ).toBe("Live Voice Call (Inbound) • Missed");

    expect(
      buildVoiceCallNote({ initiator: "buyer", state: "declined" })
    ).toBe("Live Voice Call (Inbound) • Declined");
  });

  it("detects stale ringing calls past timeout without affecting connected/ended calls", () => {
    const now = Date.now();
    const freshStart = new Date(now - 10_000).toISOString();
    const staleStart = new Date(now - VOICE_RING_TIMEOUT_MS - 5_000).toISOString();

    expect(
      isVoiceCallStaleRinging(
        { channel: "web_voice", voiceState: "ringing", startedAt: freshStart },
        now
      )
    ).toBe(false);

    expect(
      isVoiceCallStaleRinging(
        { channel: "web_voice", voiceState: "ringing", startedAt: staleStart },
        now
      )
    ).toBe(true);

    expect(
      isVoiceCallStaleRinging(
        { channel: "web_voice", voiceState: "connected", startedAt: staleStart },
        now
      )
    ).toBe(false);
  });

  it("strips raw SDP and ICE candidates when finalizing a call and computes duration", () => {
    const existing = {
      channel: "web_voice",
      voiceState: "connected",
      initiator: "buyer",
      callerName: "Kashif Javed Lone",
      dealerName: "Southern Auto Group",
      vehicleTitle: "2019 Ford Ranger Wildtrak 4x4",
      sdpOffer: "v=0\r\no=- 12345 2 IN IP4 127.0.0.1\r\n...",
      sdpAnswer: "v=0\r\no=- 99999 2 IN IP4 127.0.0.1\r\n...",
      callerCandidates: [{ candidate: "candidate:1 1 udp 2122260223 192.168.1.5 54321 typ host" }],
      calleeCandidates: [{ candidate: "candidate:2 1 udp 2122260223 10.0.0.2 54322 typ host" }],
      startedAt: "2026-12-28T10:00:00.000Z",
      connectedAt: "2026-12-28T10:00:10.000Z",
    };

    const finalized = buildFinalizedVoiceDetails(existing, {
      reason: "ended",
      endedAtIso: "2026-12-28T10:02:15.000Z",
    });

    expect(finalized.voiceState).toBe("ended");
    expect(finalized.outcome).toBe("answered");
    expect(finalized.durationSeconds).toBe(125);
    expect(finalized.note).toBe("Live Voice Call (Inbound) • Answered • 02:05");
    expect(finalized.sdpOffer).toBeUndefined();
    expect(finalized.sdpAnswer).toBeUndefined();
    expect(finalized.callerCandidates).toBeUndefined();
    expect(finalized.calleeCandidates).toBeUndefined();
  });

  it("deduplicates ICE candidates cleanly", () => {
    const merged = mergeUniqueCandidates(
      [{ candidate: "cand-1" }, { candidate: "cand-2" }],
      [{ candidate: "cand-2" }, { candidate: "cand-3" }, { candidate: "" }]
    );
    expect(merged.map((c) => c.candidate)).toEqual(["cand-1", "cand-2", "cand-3"]);
  });

  it("validates WebRTC signaling payloads with Zod", () => {
    const validOffer = VoiceSignalRequestSchema.safeParse({
      action: "offer",
      sdpOffer: "v=0\r\no=- 123456789 2 IN IP4 127.0.0.1\r\ns=-\r\n",
      vehicleTitle: "2026 Toyota RAY GXL",
    });
    expect(validOffer.success).toBe(true);

    const invalidOffer = VoiceSignalRequestSchema.safeParse({
      action: "offer",
      sdpOffer: "too-short",
    });
    expect(invalidOffer.success).toBe(false);

    const validEnd = VoiceSignalRequestSchema.safeParse({
      action: "end",
      callId: "11111111-1111-4111-8111-111111111111",
      reason: "ended",
      durationSeconds: 42,
    });
    expect(validEnd.success).toBe(true);
  });

  it("extracts voice snapshots and ignores non-voice activity rows", () => {
    const ignored = extractVoiceSnapshot({
      id: "row-1",
      lead_id: "lead-1",
      details: { channel: "web_chat", body: "Hello" },
      created_at: "2026-12-28T10:00:00.000Z",
    });
    expect(ignored).toBeNull();

    const snap = extractVoiceSnapshot({
      id: "row-2",
      lead_id: "lead-1",
      details: {
        channel: "web_voice",
        voiceState: "ringing",
        initiator: "buyer",
        callerName: "Alex Buyer",
        dealerName: "Southern Auto Group",
        sdpOffer: "v=0\r\nsdp-offer-payload-example",
        callerCandidates: [{ candidate: "cand-a" }],
        startedAt: "2026-12-28T10:00:00.000Z",
      },
      created_at: "2026-12-28T10:00:00.000Z",
    });
    expect(snap).not.toBeNull();
    expect(snap?.callId).toBe("row-2");
    expect(snap?.voiceState).toBe("ringing");
    expect(snap?.callerCandidates).toHaveLength(1);
  });
});
