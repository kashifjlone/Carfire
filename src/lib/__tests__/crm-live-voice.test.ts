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

import {
  attachRemoteStreamToAudioElement,
  buildRtcConfiguration,
  classifyMicrophoneError,
  collectUnsentCandidates,
  detectMobilePlatform,
  ensureBidirectionalAudioTransceivers,
  isInAppBrowser,
  resolveRemoteAudioStream,
  SILENT_WAV_DATA_URI,
} from "@/lib/crm/webrtc-client";
import nextConfig from "../../../next.config";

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

  it("classifies mobile microphone permission failures with actionable Android/iOS guidance", () => {
    expect(detectMobilePlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe("android");
    expect(detectMobilePlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)")).toBe("ios");
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; wv) Instagram")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14) Chrome/124.0.0.0 Mobile Safari/537.36")).toBe(false);

    const androidOsBlocked = classifyMicrophoneError({
      errorName: "NotAllowedError",
      platform: "android",
      inAppBrowser: false,
      permissionState: "prompt",
      isSecureContext: true,
    });
    expect(androidOsBlocked.code).toBe("os_permission_blocked");
    expect(androidOsBlocked.hint).toContain("Apps → Chrome → Permissions → Microphone");
    expect(androidOsBlocked.canRetryPrompt).toBe(true);

    const iosDenied = classifyMicrophoneError({
      errorName: "NotAllowedError",
      platform: "ios",
      inAppBrowser: false,
      permissionState: "denied",
      isSecureContext: true,
    });
    expect(iosDenied.code).toBe("permission_denied");
    expect(iosDenied.hint).toContain("Settings → Safari → Microphone");

    const webViewBlocked = classifyMicrophoneError({
      errorName: "NotAllowedError",
      platform: "android",
      inAppBrowser: true,
      permissionState: "prompt",
      isSecureContext: true,
    });
    expect(webViewBlocked.code).toBe("in_app_browser");
    expect(webViewBlocked.canRetryPrompt).toBe(false);
  });

  it("explicitly allows self-origin microphone via Permissions-Policy in next.config.ts", async () => {
    const headerRules = (await nextConfig.headers?.()) || [];
    const policyHeader = headerRules
      .flatMap((rule) => rule.headers)
      .find((h) => h.key.toLowerCase() === "permissions-policy");
    expect(policyHeader?.value).toContain("microphone=(self)");
  });

  it("handles empty event.streams by attaching remote audio track to a stream and enabling it", () => {
    const fakeTrack = { id: "remote-audio-1", kind: "audio", enabled: false } as unknown as MediaStreamTrack;
    const added: MediaStreamTrack[] = [];
    const existingStream = {
      getTracks: () => added,
      addTrack: (t: MediaStreamTrack) => added.push(t),
    } as unknown as MediaStream;

    const resolved = resolveRemoteAudioStream(existingStream, [], fakeTrack);
    expect(resolved).toBe(existingStream);
    expect(fakeTrack.enabled).toBe(true);
    expect(added).toHaveLength(1);
    expect(added[0]).toBe(fakeTrack);
  });

  it("clears silent prime src before attaching remote srcObject and reports autoplay blocks", async () => {
    const fakeStream = { id: "remote-stream" } as unknown as MediaStream;
    let srcAttr: string | null = SILENT_WAV_DATA_URI;
    let playShouldFail = true;
    let isPaused = true;

    const fakeAudio = {
      srcObject: null as MediaStream | null,
      muted: true,
      volume: 0,
      get paused() {
        return isPaused;
      },
      getAttribute: (name: string) => (name === "src" ? srcAttr : null),
      removeAttribute: (name: string) => {
        if (name === "src") srcAttr = null;
      },
      pause: () => {
        isPaused = true;
      },
      play: async () => {
        if (playShouldFail) {
          throw new Error("NotAllowedError");
        }
        isPaused = false;
      },
    } as unknown as HTMLAudioElement;

    const blockedResult = await attachRemoteStreamToAudioElement(fakeAudio, fakeStream);
    expect(srcAttr).toBeNull();
    expect(fakeAudio.srcObject).toBe(fakeStream);
    expect(fakeAudio.muted).toBe(false);
    expect(fakeAudio.volume).toBe(1);
    expect(blockedResult).toEqual({ playing: false, blocked: true });

    playShouldFail = false;
    const resumedResult = await attachRemoteStreamToAudioElement(fakeAudio, fakeStream);
    expect(resumedResult).toEqual({ playing: true, blocked: false });
  });

  it("upgrades non-sendrecv audio transceivers to sendrecv and filters unsent ICE candidates", () => {
    const audioTransceiver = {
      direction: "recvonly",
      receiver: { track: { kind: "audio" } },
      sender: { track: null },
    };
    const fakePc = {
      getTransceivers: () => [audioTransceiver],
    } as unknown as RTCPeerConnection;

    ensureBidirectionalAudioTransceivers(fakePc);
    expect(audioTransceiver.direction).toBe("sendrecv");

    const sent = new Set(["cand-1"]);
    const batch = collectUnsentCandidates(
      [
        { candidate: "cand-1" },
        { candidate: "cand-2" },
        { candidate: "cand-2" },
        { candidate: "cand-3" },
        { candidate: "" },
      ],
      sent
    );
    expect(batch.map((c) => c.candidate)).toEqual(["cand-2", "cand-3"]);
  });

  it("builds ICE configuration with optional single or comma-separated TURN relay URLs", () => {
    const prevUrl = process.env.NEXT_PUBLIC_WEBRTC_TURN_URL;
    const prevUser = process.env.NEXT_PUBLIC_WEBRTC_TURN_USERNAME;
    const prevCred = process.env.NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL;

    try {
      delete process.env.NEXT_PUBLIC_WEBRTC_TURN_URL;
      delete process.env.NEXT_PUBLIC_WEBRTC_TURN_USERNAME;
      delete process.env.NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL;

      const stunOnly = buildRtcConfiguration();
      expect(stunOnly.iceServers).toHaveLength(3);

      process.env.NEXT_PUBLIC_WEBRTC_TURN_URL =
        "turn:turn.carfire.co.uk:3478?transport=udp";
      process.env.NEXT_PUBLIC_WEBRTC_TURN_USERNAME = "carfire";
      process.env.NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL = "test-secret";

      const singleTurn = buildRtcConfiguration();
      expect(singleTurn.iceServers).toHaveLength(4);
      expect(singleTurn.iceServers?.[3]).toEqual({
        urls: "turn:turn.carfire.co.uk:3478?transport=udp",
        username: "carfire",
        credential: "test-secret",
      });

      process.env.NEXT_PUBLIC_WEBRTC_TURN_URL =
        " turn:turn.carfire.co.uk:3478?transport=udp , turn:turn.carfire.co.uk:3478?transport=tcp , turns:turn.carfire.co.uk:5349?transport=tcp ";

      const multiTurn = buildRtcConfiguration();
      expect(multiTurn.iceServers).toHaveLength(4);
      expect(multiTurn.iceServers?.[3]).toEqual({
        urls: [
          "turn:turn.carfire.co.uk:3478?transport=udp",
          "turn:turn.carfire.co.uk:3478?transport=tcp",
          "turns:turn.carfire.co.uk:5349?transport=tcp",
        ],
        username: "carfire",
        credential: "test-secret",
      });
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_WEBRTC_TURN_URL;
      else process.env.NEXT_PUBLIC_WEBRTC_TURN_URL = prevUrl;
      if (prevUser === undefined) delete process.env.NEXT_PUBLIC_WEBRTC_TURN_USERNAME;
      else process.env.NEXT_PUBLIC_WEBRTC_TURN_USERNAME = prevUser;
      if (prevCred === undefined) delete process.env.NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL;
      else process.env.NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL = prevCred;
    }
  });
});
