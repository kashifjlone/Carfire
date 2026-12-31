"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LiveVoiceCallSnapshot,
  SerializedIceCandidate,
} from "@/lib/crm/live-voice";
import {
  attachRemoteStreamToAudioElement,
  buildRtcConfiguration,
  collectUnsentCandidates,
  ensureBidirectionalAudioTransceivers,
  MicrophoneAccessError,
  primeRemoteAudioElement,
  requestMicrophoneStream,
  resolveRemoteAudioStream,
  serializeIceCandidate,
  startVoiceRingtone,
  testAndRequestMicrophonePermission,
  waitForIceGathering,
  type MicrophoneErrorCode,
} from "@/lib/crm/webrtc-client";
import { useRealtimeSubscription } from "@/lib/realtime/client";

export type VoiceCallPhase = "idle" | "calling" | "incoming" | "connecting" | "connected";

interface UseLiveVoiceCallOptions {
  role: "buyer" | "dealer";
  enabled: boolean;
  /** Required when role === "buyer" */
  authToken?: string | null;
  /** Optional opaque Supabase Realtime Broadcast topic for instant 0.1s signaling */
  realtimeTopic?: string | null;
  onIncomingCall?: (call: LiveVoiceCallSnapshot) => void;
  onCallEnded?: (call: LiveVoiceCallSnapshot | null, statusText: string) => void;
}

export function useLiveVoiceCall({
  role,
  enabled,
  authToken,
  realtimeTopic,
  onIncomingCall,
  onCallEnded,
}: UseLiveVoiceCallOptions) {
  const [phase, setPhase] = useState<VoiceCallPhase>("idle");
  const [activeCall, setActiveCall] = useState<LiveVoiceCallSnapshot | null>(null);
  const [incomingCall, setIncomingCall] = useState<LiveVoiceCallSnapshot | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [remoteAudioActive, setRemoteAudioActive] = useState(false);
  const [iceConnectionState, setIceConnectionState] =
    useState<RTCIceConnectionState | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceErrorHint, setVoiceErrorHint] = useState<string | null>(null);
  const [voiceErrorCode, setVoiceErrorCode] = useState<MicrophoneErrorCode | null>(null);
  const [canRetryMicPrompt, setCanRetryMicPrompt] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const stopRingtoneRef = useRef<(() => void) | null>(null);

  const phaseRef = useRef<VoiceCallPhase>("idle");
  const isMutedRef = useRef<boolean>(false);
  const activeCallIdRef = useRef<string | null>(null);
  /** True only AFTER initial POST offer/answer succeeds, preventing JSONB race overwrites */
  const signalingReadyForIceRef = useRef<boolean>(false);
  const remoteDescSetRef = useRef<boolean>(false);
  const appliedRemoteCandidatesRef = useRef<Set<string>>(new Set());
  const localCandidatesBufferRef = useRef<SerializedIceCandidate[]>([]);
  const sentLocalCandidatesRef = useRef<Set<string>>(new Set());
  const iceFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceFlushInFlightRef = useRef<boolean>(false);
  const dismissedCallIdsRef = useRef<Set<string>>(new Set());
  const connectedAtMsRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onIncomingCallRef = useRef(onIncomingCall);
  const onCallEndedRef = useRef(onCallEnded);
  const pollIncomingRef = useRef<(() => Promise<void>) | null>(null);
  const pollCallStateRef = useRef<(() => Promise<void>) | null>(null);

  const { connected: realtimeConnected } = useRealtimeSubscription({
    topic: realtimeTopic,
    events: ["voice_signal"],
    enabled: Boolean(enabled && realtimeTopic && (role === "dealer" || authToken)),
    onEvent: (payload) => {
      if (phaseRef.current === "idle") {
        void pollIncomingRef.current?.();
        return;
      }
      const currentId = activeCallIdRef.current;
      if (payload.callId && currentId && payload.callId !== currentId) return;
      void pollCallStateRef.current?.();
    },
  });
  onIncomingCallRef.current = onIncomingCall;
  onCallEndedRef.current = onCallEnded;

  const endpoint = role === "buyer" ? "/api/public/live-voice" : "/api/admin/live-voice";

  const buildHeaders = useCallback(
    (json = false): HeadersInit => {
      const hdrs: Record<string, string> = {};
      if (json) hdrs["Content-Type"] = "application/json";
      if (role === "buyer" && authToken) {
        hdrs["Authorization"] = `Bearer ${authToken}`;
      }
      return hdrs;
    },
    [role, authToken]
  );

  const updatePhase = useCallback((next: VoiceCallPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const stopRingtone = useCallback(() => {
    if (stopRingtoneRef.current) {
      stopRingtoneRef.current();
      stopRingtoneRef.current = null;
    }
  }, []);

  const attemptPlayRemoteAudio = useCallback(async () => {
    const el = remoteAudioRef.current;
    const stream = remoteStreamRef.current;
    if (!el || !stream) return false;

    // Ensure every remote audio track is enabled
    if (typeof stream.getAudioTracks === "function") {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = true;
      });
    }

    const result = await attachRemoteStreamToAudioElement(el, stream);
    setAudioPlaybackBlocked(result.blocked);
    return result.playing;
  }, []);

  const cleanupMediaAndPeer = useCallback(() => {
    stopRingtone();
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (iceFlushTimerRef.current) {
      clearTimeout(iceFlushTimerRef.current);
      iceFlushTimerRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // Ignore close errors
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => {
        try {
          t.onunmute = null;
          t.onmute = null;
        } catch {
          // Ignore cleanup errors
        }
      });
      remoteStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      try {
        remoteAudioRef.current.pause();
        remoteAudioRef.current.srcObject = null;
        remoteAudioRef.current.removeAttribute("src");
      } catch {
        // Ignore audio element reset errors
      }
    }
    activeCallIdRef.current = null;
    signalingReadyForIceRef.current = false;
    remoteDescSetRef.current = false;
    appliedRemoteCandidatesRef.current.clear();
    localCandidatesBufferRef.current = [];
    sentLocalCandidatesRef.current.clear();
    iceFlushInFlightRef.current = false;
    connectedAtMsRef.current = null;
    isMutedRef.current = false;
    setIsMuted(false);
    setElapsedSeconds(0);
    setAudioPlaybackBlocked(false);
    setRemoteAudioActive(false);
    setIceConnectionState(null);
  }, [stopRingtone]);

  const showTempStatus = useCallback((text: string) => {
    setStatusMessage(text);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === text ? null : prev));
    }, 4000);
  }, []);

  const applyRemoteCandidates = useCallback(
    async (pc: RTCPeerConnection, candidates: SerializedIceCandidate[]) => {
      if (!remoteDescSetRef.current) return;
      for (const c of candidates) {
        if (!c?.candidate || appliedRemoteCandidatesRef.current.has(c.candidate)) continue;
        appliedRemoteCandidatesRef.current.add(c.candidate);
        try {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        } catch {
          // Ignore late/incompatible candidates
        }
      }
    },
    []
  );

  /**
   * Sequentially flushes unsent local trickle ICE candidates in a single batched POST
   * so concurrent requests never clobber `lead_activities.details` JSONB.
   */
  const flushLocalCandidatesNow = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (!callId || !signalingReadyForIceRef.current || iceFlushInFlightRef.current) return;

    const batch = collectUnsentCandidates(
      localCandidatesBufferRef.current,
      sentLocalCandidatesRef.current,
      35
    );
    if (batch.length === 0) return;

    iceFlushInFlightRef.current = true;
    batch.forEach((c) => sentLocalCandidatesRef.current.add(c.candidate));

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: buildHeaders(true),
        body: JSON.stringify({
          action: "ice",
          callId,
          candidates: batch,
        }),
      });
      if (!res.ok) {
        // Allow retry if signaling request failed transiently
        batch.forEach((c) => sentLocalCandidatesRef.current.delete(c.candidate));
      }
    } catch {
      batch.forEach((c) => sentLocalCandidatesRef.current.delete(c.candidate));
    } finally {
      iceFlushInFlightRef.current = false;
      // If more candidates arrived while this batch was in flight, flush them next
      const remaining = collectUnsentCandidates(
        localCandidatesBufferRef.current,
        sentLocalCandidatesRef.current,
        1
      );
      if (remaining.length > 0 && signalingReadyForIceRef.current && activeCallIdRef.current === callId) {
        iceFlushTimerRef.current = setTimeout(() => {
          void flushLocalCandidatesNow();
        }, 250);
      }
    }
  }, [endpoint, buildHeaders]);

  const scheduleFlushLocalCandidates = useCallback(
    (delayMs = 250) => {
      if (!signalingReadyForIceRef.current || !activeCallIdRef.current) return;
      if (iceFlushTimerRef.current) {
        clearTimeout(iceFlushTimerRef.current);
      }
      iceFlushTimerRef.current = setTimeout(() => {
        iceFlushTimerRef.current = null;
        void flushLocalCandidatesNow();
      }, delayMs);
    },
    [flushLocalCandidatesNow]
  );

  const attachPeerHandlers = useCallback(
    (pc: RTCPeerConnection) => {
      pc.ontrack = (event) => {
        const nextStream = resolveRemoteAudioStream(
          remoteStreamRef.current,
          event.streams,
          event.track
        );
        if (!nextStream) return;
        remoteStreamRef.current = nextStream;

        if (event.track) {
          event.track.onunmute = () => {
            setRemoteAudioActive(true);
            void attemptPlayRemoteAudio();
          };
          if (!event.track.muted && event.track.readyState === "live") {
            setRemoteAudioActive(true);
          }
        }

        void attemptPlayRemoteAudio();
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const serialized = serializeIceCandidate(event.candidate);
        if (!serialized.candidate) return;
        localCandidatesBufferRef.current.push(serialized);
        if (signalingReadyForIceRef.current && activeCallIdRef.current) {
          scheduleFlushLocalCandidates(250);
        }
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        setIceConnectionState(state);

        if (state === "connected" || state === "completed") {
          // Ensure local mic wasn't inadvertently muted when ringtone closed on mobile
          if (localStreamRef.current) {
            localStreamRef.current.getAudioTracks().forEach((track) => {
              track.enabled = !isMutedRef.current;
            });
          }
          // Re-trigger playback once the media transport actually opens
          void attemptPlayRemoteAudio();
        } else if (state === "failed" && phaseRef.current === "connected") {
          setVoiceError("Audio connection dropped between networks.");
          setVoiceErrorHint(
            "Direct peer-to-peer audio was blocked by a mobile or Wi-Fi firewall. Try reconnecting or switching network."
          );
          setCanRetryMicPrompt(false);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          void attemptPlayRemoteAudio();
        } else if (pc.connectionState === "failed" && phaseRef.current === "connected") {
          setVoiceError("Voice connection dropped. Please check your internet or try calling again.");
        }
      };
    },
    [attemptPlayRemoteAudio, scheduleFlushLocalCandidates]
  );

  const finishLocally = useCallback(
    (call: LiveVoiceCallSnapshot | null, statusText: string) => {
      if (call?.callId) {
        dismissedCallIdsRef.current.add(call.callId);
      }
      cleanupMediaAndPeer();
      setActiveCall(null);
      setIncomingCall(null);
      updatePhase("idle");
      showTempStatus(statusText);
      onCallEndedRef.current?.(call, statusText);
    },
    [cleanupMediaAndPeer, updatePhase, showTempStatus]
  );

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
    setVoiceErrorHint(null);
    setVoiceErrorCode(null);
    setCanRetryMicPrompt(false);
  }, []);

  const applyVoiceFailure = useCallback((err: unknown, fallbackMessage: string) => {
    if (err instanceof MicrophoneAccessError) {
      setVoiceError(err.message);
      setVoiceErrorHint(err.hint);
      setVoiceErrorCode(err.code);
      setCanRetryMicPrompt(err.canRetryPrompt);
    } else {
      setVoiceError(err instanceof Error ? err.message : fallbackMessage);
      setVoiceErrorHint(null);
      setVoiceErrorCode(null);
      setCanRetryMicPrompt(false);
    }
  }, []);

  const requestMicPermission = useCallback(async () => {
    if (requestingMic) return;
    setRequestingMic(true);
    clearVoiceError();
    try {
      await testAndRequestMicrophonePermission();
      showTempStatus("Microphone enabled! Tap Call to connect.");
    } catch (err) {
      applyVoiceFailure(err, "Could not enable microphone.");
    } finally {
      setRequestingMic(false);
    }
  }, [requestingMic, clearVoiceError, showTempStatus, applyVoiceFailure]);

  /**
   * Explicit user-gesture recovery if mobile Chrome/Safari blocked remote `<audio>` autoplay.
   */
  const resumeRemoteAudio = useCallback(async () => {
    const el = remoteAudioRef.current;
    if (!el) return;

    // Fallback: rebuild remote stream from active peer receivers if `remoteStreamRef` missed a track
    if (!remoteStreamRef.current && pcRef.current && typeof pcRef.current.getReceivers === "function") {
      const audioTrack = pcRef.current
        .getReceivers()
        .map((r) => r.track)
        .find((t) => t && t.kind === "audio" && t.readyState === "live");
      if (audioTrack) {
        remoteStreamRef.current = resolveRemoteAudioStream(null, undefined, audioTrack);
      }
    }

    if (remoteStreamRef.current) {
      const playing = await attemptPlayRemoteAudio();
      if (playing) {
        showTempStatus("Speaker audio enabled.");
      }
    } else {
      primeRemoteAudioElement(el);
    }
  }, [attemptPlayRemoteAudio, showTempStatus]);

  const startCall = useCallback(
    async (params?: { leadId?: string; vehicleTitle?: string }) => {
      if (phaseRef.current !== "idle") return;
      if (role === "buyer" && !authToken) {
        setVoiceError("Please start a Live Chat first so we can connect your call.");
        return;
      }

      stopRingtone();
      clearVoiceError();
      setStatusMessage(null);
      // Unlock <audio> synchronously inside the user's tap gesture
      primeRemoteAudioElement(remoteAudioRef.current);
      updatePhase("calling");

      try {
        const stream = await requestMicrophoneStream();
        localStreamRef.current = stream;

        const pc = new RTCPeerConnection(buildRtcConfiguration());
        pcRef.current = pc;
        signalingReadyForIceRef.current = false;
        localCandidatesBufferRef.current = [];
        sentLocalCandidatesRef.current.clear();
        appliedRemoteCandidatesRef.current.clear();
        remoteDescSetRef.current = false;

        attachPeerHandlers(pc);
        stream.getAudioTracks().forEach((track) => {
          track.enabled = true;
          pc.addTrack(track, stream);
        });
        ensureBidirectionalAudioTransceivers(pc);

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc, 1500);

        const initialCandidates = collectUnsentCandidates(
          localCandidatesBufferRef.current,
          sentLocalCandidatesRef.current,
          35
        );
        initialCandidates.forEach((c) => sentLocalCandidatesRef.current.add(c.candidate));

        const sdpOffer = pc.localDescription?.sdp || offer.sdp || "";
        const res = await fetch(endpoint, {
          method: "POST",
          headers: buildHeaders(true),
          body: JSON.stringify({
            action: "offer",
            sdpOffer,
            candidates: initialCandidates,
            leadId: params?.leadId,
            vehicleTitle: params?.vehicleTitle,
          }),
        });

        const data = (await res.json()) as {
          success?: boolean;
          error?: string;
          call?: LiveVoiceCallSnapshot;
        };

        if (!res.ok || !data.success || !data.call) {
          throw new Error(data.error || "Could not place live voice call.");
        }

        activeCallIdRef.current = data.call.callId;
        signalingReadyForIceRef.current = true;
        setActiveCall(data.call);
        // Flush any late ICE candidates gathered while POST offer was in flight
        scheduleFlushLocalCandidates(100);
        stopRingtoneRef.current = startVoiceRingtone("outgoing");

        // Auto-timeout ringing call after 45 seconds
        ringTimeoutRef.current = setTimeout(() => {
          if (phaseRef.current === "calling" && activeCallIdRef.current) {
            const cid = activeCallIdRef.current;
            void fetch(endpoint, {
              method: "POST",
              headers: buildHeaders(true),
              body: JSON.stringify({ action: "end", callId: cid, reason: "missed" }),
            });
            finishLocally(
              data.call!,
              role === "buyer"
                ? "Team didn't answer yet — feel free to leave a chat message!"
                : "No answer from buyer."
            );
          }
        }, 45_000);
      } catch (err) {
        cleanupMediaAndPeer();
        setActiveCall(null);
        updatePhase("idle");
        applyVoiceFailure(err, "Could not start voice call.");
      }
    },
    [
      role,
      authToken,
      endpoint,
      buildHeaders,
      stopRingtone,
      attachPeerHandlers,
      scheduleFlushLocalCandidates,
      cleanupMediaAndPeer,
      updatePhase,
      finishLocally,
      clearVoiceError,
      applyVoiceFailure,
    ]
  );

  const answerIncomingCall = useCallback(async () => {
    const target = incomingCall;
    if (!target || !target.sdpOffer) return;

    // Synchronously stop ringtone AND unlock <audio> inside the user's tap gesture
    stopRingtone();
    clearVoiceError();
    primeRemoteAudioElement(remoteAudioRef.current);
    updatePhase("connecting");

    try {
      const stream = await requestMicrophoneStream();
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(buildRtcConfiguration());
      pcRef.current = pc;
      signalingReadyForIceRef.current = false;
      localCandidatesBufferRef.current = [];
      sentLocalCandidatesRef.current.clear();
      appliedRemoteCandidatesRef.current.clear();
      remoteDescSetRef.current = false;

      // 1. Attach handlers FIRST so `ontrack` is guaranteed to catch the remote offer track
      attachPeerHandlers(pc);

      // 2. Apply remote offer FIRST (Unified Plan: creates the matched remote audio transceiver)
      await pc.setRemoteDescription({ type: "offer", sdp: target.sdpOffer });
      remoteDescSetRef.current = true;

      // 3. Attach local mic track to that transceiver & verify sendrecv direction
      stream.getAudioTracks().forEach((track) => {
        track.enabled = true;
        pc.addTrack(track, stream);
      });
      ensureBidirectionalAudioTransceivers(pc);

      await applyRemoteCandidates(pc, target.callerCandidates || []);

      // 4. Create answer & gather primary ICE candidates BEFORE allowing trickle POSTs
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc, 1500);

      const initialCandidates = collectUnsentCandidates(
        localCandidatesBufferRef.current,
        sentLocalCandidatesRef.current,
        35
      );
      initialCandidates.forEach((c) => sentLocalCandidatesRef.current.add(c.candidate));

      const sdpAnswer = pc.localDescription?.sdp || answer.sdp || "";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: buildHeaders(true),
        body: JSON.stringify({
          action: "answer",
          callId: target.callId,
          sdpAnswer,
          candidates: initialCandidates,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        call?: LiveVoiceCallSnapshot;
      };

      if (!res.ok || !data.success || !data.call) {
        throw new Error(data.error || "Could not connect to call.");
      }

      activeCallIdRef.current = target.callId;
      signalingReadyForIceRef.current = true;

      // Apply any caller trickle candidates that arrived while callee was answering
      await applyRemoteCandidates(pc, data.call.callerCandidates || []);
      // Flush any late callee candidates gathered while POST answer was in flight
      scheduleFlushLocalCandidates(100);

      setIncomingCall(null);
      setActiveCall(data.call);
      connectedAtMsRef.current = Date.now();
      updatePhase("connected");

      // Re-attempt remote audio playback right after entering connected state
      void attemptPlayRemoteAudio();
    } catch (err) {
      cleanupMediaAndPeer();
      setIncomingCall(null);
      setActiveCall(null);
      updatePhase("idle");
      applyVoiceFailure(err, "Failed to answer call.");
    }
  }, [
    incomingCall,
    stopRingtone,
    updatePhase,
    attachPeerHandlers,
    applyRemoteCandidates,
    scheduleFlushLocalCandidates,
    attemptPlayRemoteAudio,
    endpoint,
    buildHeaders,
    cleanupMediaAndPeer,
    clearVoiceError,
    applyVoiceFailure,
  ]);

  const declineIncomingCall = useCallback(async () => {
    const target = incomingCall;
    stopRingtone();
    if (!target) {
      updatePhase("idle");
      return;
    }

    dismissedCallIdsRef.current.add(target.callId);
    setIncomingCall(null);
    updatePhase("idle");

    try {
      await fetch(endpoint, {
        method: "POST",
        headers: buildHeaders(true),
        body: JSON.stringify({
          action: "end",
          callId: target.callId,
          reason: "declined",
        }),
      });
    } catch {
      // Best-effort decline signal
    }
    onCallEndedRef.current?.(target, "Call declined.");
  }, [incomingCall, stopRingtone, updatePhase, endpoint, buildHeaders]);

  const hangUp = useCallback(async () => {
    const call = activeCall || incomingCall;
    const callId = activeCallIdRef.current || call?.callId;
    const wasConnected = phaseRef.current === "connected";
    const duration =
      wasConnected && connectedAtMsRef.current
        ? Math.max(1, Math.round((Date.now() - connectedAtMsRef.current) / 1000))
        : 0;

    finishLocally(call || null, wasConnected ? "Voice call ended." : "Call cancelled.");

    if (callId) {
      try {
        await fetch(endpoint, {
          method: "POST",
          headers: buildHeaders(true),
          body: JSON.stringify({
            action: "end",
            callId,
            reason: wasConnected ? "ended" : "cancelled",
            durationSeconds: duration,
          }),
        });
      } catch {
        // Non-blocking cleanup
      }
    }
  }, [activeCall, incomingCall, finishLocally, endpoint, buildHeaders]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, []);

  // Automatically resume blocked remote audio on the very next tap/click anywhere on the page
  useEffect(() => {
    if (!audioPlaybackBlocked || phase !== "connected") return;
    const unlock = () => {
      void attemptPlayRemoteAudio();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("touchstart", unlock, { once: true });
    window.addEventListener("click", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("click", unlock);
    };
  }, [audioPlaybackBlocked, phase, attemptPlayRemoteAudio]);

  // Live duration timer + inbound audio / playback health check while connected
  useEffect(() => {
    if (phase !== "connected") return;
    if (!connectedAtMsRef.current) {
      connectedAtMsRef.current = Date.now();
    }

    const durationTimer = window.setInterval(() => {
      if (connectedAtMsRef.current) {
        setElapsedSeconds(Math.floor((Date.now() - connectedAtMsRef.current) / 1000));
      }
    }, 1000);

    const statsTimer = window.setInterval(async () => {
      const pc = pcRef.current;
      const el = remoteAudioRef.current;

      // Fallback: if audio element has a stream but browser paused it, detect & retry playback
      if (el && remoteStreamRef.current && el.paused) {
        void attemptPlayRemoteAudio();
      }

      if (!pc || typeof pc.getStats !== "function") return;
      try {
        const stats = await pc.getStats();
        stats.forEach((report) => {
          if (
            report.type === "inbound-rtp" &&
            (report.kind === "audio" ||
              (report as unknown as { mediaType?: string }).mediaType === "audio")
          ) {
            const packets = Number(
              (report as unknown as { packetsReceived?: number }).packetsReceived || 0
            );
            if (packets > 0) {
              setRemoteAudioActive(true);
            }
          }
        });
      } catch {
        // Non-fatal stats poll failure
      }
    }, 2000);

    return () => {
      window.clearInterval(durationTimer);
      window.clearInterval(statsTimer);
    };
  }, [phase, attemptPlayRemoteAudio]);

  // Poll for incoming calls when idle
  useEffect(() => {
    if (!enabled || phase !== "idle") return;
    if (role === "buyer" && !authToken) return;

    const pollIncoming = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (phaseRef.current !== "idle") return;
      try {
        const res = await fetch(endpoint, {
          headers: buildHeaders(false),
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          success?: boolean;
          incomingCall?: LiveVoiceCallSnapshot | null;
          incomingCalls?: LiveVoiceCallSnapshot[];
        };

        const found =
          role === "buyer"
            ? data.incomingCall || null
            : (data.incomingCalls || []).find(
                (c) => !dismissedCallIdsRef.current.has(c.callId)
              ) || null;

        if (found && !dismissedCallIdsRef.current.has(found.callId)) {
          setIncomingCall(found);
          updatePhase("incoming");
          stopRingtoneRef.current = startVoiceRingtone("incoming");
          onIncomingCallRef.current?.(found);
        }
      } catch {
        // Silent poll retry
      }
    };

    pollIncomingRef.current = pollIncoming;
    void pollIncoming();
    const intervalMs = realtimeConnected ? 45_000 : role === "buyer" ? 2800 : 3000;
    const interval = window.setInterval(pollIncoming, intervalMs);
    return () => {
      window.clearInterval(interval);
      if (pollIncomingRef.current === pollIncoming) {
        pollIncomingRef.current = null;
      }
    };
  }, [enabled, phase, role, authToken, endpoint, buildHeaders, updatePhase, realtimeConnected]);

  // Poll active call state (calling / incoming / connected) for answer, trickle ICE & remote hangup
  useEffect(() => {
    if (!enabled) return;
    const callId = activeCall?.callId || incomingCall?.callId;
    if (!callId || phase === "idle") return;
    if (role === "buyer" && !authToken) return;

    const pollCallState = async () => {
      try {
        const res = await fetch(`${endpoint}?callId=${encodeURIComponent(callId)}`, {
          headers: buildHeaders(false),
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          success?: boolean;
          call?: LiveVoiceCallSnapshot | null;
        };
        const latest = data.call;
        if (!latest) return;

        // Remote side ended / declined / cancelled / missed
        if (
          latest.voiceState === "ended" ||
          latest.voiceState === "declined" ||
          latest.voiceState === "missed" ||
          latest.voiceState === "cancelled"
        ) {
          const msg =
            latest.voiceState === "declined"
              ? "Call was declined."
              : latest.voiceState === "missed"
              ? "Call missed."
              : latest.voiceState === "cancelled"
              ? "Caller hung up."
              : "Voice call ended.";
          finishLocally(latest, msg);
          return;
        }

        // Caller waiting for answer -> apply SDP answer & connect!
        if (
          phaseRef.current === "calling" &&
          latest.voiceState === "connected" &&
          latest.sdpAnswer &&
          pcRef.current
        ) {
          stopRingtone();
          if (ringTimeoutRef.current) {
            clearTimeout(ringTimeoutRef.current);
            ringTimeoutRef.current = null;
          }
          if (!remoteDescSetRef.current) {
            await pcRef.current.setRemoteDescription({
              type: "answer",
              sdp: latest.sdpAnswer,
            });
            remoteDescSetRef.current = true;
          }
          // Re-verify caller mic tracks stay enabled after ringback AudioContext closes
          if (localStreamRef.current) {
            localStreamRef.current.getAudioTracks().forEach((track) => {
              track.enabled = !isMutedRef.current;
            });
          }
          await applyRemoteCandidates(pcRef.current, latest.calleeCandidates || []);
          setActiveCall(latest);
          connectedAtMsRef.current = Date.now();
          updatePhase("connected");
          void attemptPlayRemoteAudio();
          return;
        }

        // Apply supplemental trickle ICE candidates while connected
        if (phaseRef.current === "connected" && pcRef.current) {
          const isCaller =
            (role === "buyer" && latest.initiator === "buyer") ||
            (role === "dealer" && latest.initiator === "dealer");
          const remoteList = isCaller
            ? latest.calleeCandidates || []
            : latest.callerCandidates || [];
          await applyRemoteCandidates(pcRef.current, remoteList);
        }
      } catch {
        // Non-blocking poll retry
      }
    };

    pollCallStateRef.current = pollCallState;
    const intervalMs = realtimeConnected
      ? phase === "connected"
        ? 20_000
        : 15_000
      : phase === "connected"
      ? 2500
      : 1200;
    const interval = window.setInterval(pollCallState, intervalMs);
    return () => {
      window.clearInterval(interval);
      if (pollCallStateRef.current === pollCallState) {
        pollCallStateRef.current = null;
      }
    };
  }, [
    enabled,
    phase,
    activeCall?.callId,
    incomingCall?.callId,
    role,
    authToken,
    endpoint,
    buildHeaders,
    stopRingtone,
    applyRemoteCandidates,
    attemptPlayRemoteAudio,
    updatePhase,
    finishLocally,
    realtimeConnected,
  ]);

  // Clean up mic & RTCPeerConnection on unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndPeer();
    };
  }, [cleanupMediaAndPeer]);

  return {
    phase,
    activeCall,
    incomingCall,
    isMuted,
    elapsedSeconds,
    audioPlaybackBlocked,
    remoteAudioActive,
    iceConnectionState,
    voiceError,
    voiceErrorHint,
    voiceErrorCode,
    canRetryMicPrompt,
    requestingMic,
    statusMessage,
    remoteAudioRef,
    startCall,
    answerIncomingCall,
    declineIncomingCall,
    hangUp,
    toggleMute,
    resumeRemoteAudio,
    requestMicPermission,
    clearVoiceError,
  };
}
