"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LiveVoiceCallSnapshot,
  SerializedIceCandidate,
} from "@/lib/crm/live-voice";
import {
  buildRtcConfiguration,
  MicrophoneAccessError,
  primeRemoteAudioElement,
  requestMicrophoneStream,
  serializeIceCandidate,
  startVoiceRingtone,
  testAndRequestMicrophonePermission,
  waitForIceGathering,
  type MicrophoneErrorCode,
} from "@/lib/crm/webrtc-client";

export type VoiceCallPhase = "idle" | "calling" | "incoming" | "connecting" | "connected";

interface UseLiveVoiceCallOptions {
  role: "buyer" | "dealer";
  enabled: boolean;
  /** Required when role === "buyer" */
  authToken?: string | null;
  onIncomingCall?: (call: LiveVoiceCallSnapshot) => void;
  onCallEnded?: (call: LiveVoiceCallSnapshot | null, statusText: string) => void;
}

export function useLiveVoiceCall({
  role,
  enabled,
  authToken,
  onIncomingCall,
  onCallEnded,
}: UseLiveVoiceCallOptions) {
  const [phase, setPhase] = useState<VoiceCallPhase>("idle");
  const [activeCall, setActiveCall] = useState<LiveVoiceCallSnapshot | null>(null);
  const [incomingCall, setIncomingCall] = useState<LiveVoiceCallSnapshot | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceErrorHint, setVoiceErrorHint] = useState<string | null>(null);
  const [voiceErrorCode, setVoiceErrorCode] = useState<MicrophoneErrorCode | null>(null);
  const [canRetryMicPrompt, setCanRetryMicPrompt] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const stopRingtoneRef = useRef<(() => void) | null>(null);

  const phaseRef = useRef<VoiceCallPhase>("idle");
  const activeCallIdRef = useRef<string | null>(null);
  const remoteDescSetRef = useRef<boolean>(false);
  const appliedRemoteCandidatesRef = useRef<Set<string>>(new Set());
  const localCandidatesBufferRef = useRef<SerializedIceCandidate[]>([]);
  const dismissedCallIdsRef = useRef<Set<string>>(new Set());
  const connectedAtMsRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onIncomingCallRef = useRef(onIncomingCall);
  const onCallEndedRef = useRef(onCallEnded);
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

  const cleanupMediaAndPeer = useCallback(() => {
    stopRingtone();
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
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
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    activeCallIdRef.current = null;
    remoteDescSetRef.current = false;
    appliedRemoteCandidatesRef.current.clear();
    localCandidatesBufferRef.current = [];
    connectedAtMsRef.current = null;
    setIsMuted(false);
    setElapsedSeconds(0);
  }, [stopRingtone]);

  const showTempStatus = useCallback((text: string) => {
    setStatusMessage(text);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === text ? null : prev));
    }, 4000);
  }, []);

  const applyRemoteCandidates = useCallback(
    async (pc: RTCPeerConnection, candidates: SerializedIceCandidate[]) => {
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

  const sendTrickleIce = useCallback(
    async (callId: string, candidate: SerializedIceCandidate) => {
      try {
        await fetch(endpoint, {
          method: "POST",
          headers: buildHeaders(true),
          body: JSON.stringify({
            action: "ice",
            callId,
            candidates: [candidate],
          }),
        });
      } catch {
        // Non-blocking trickle ICE failure
      }
    },
    [endpoint, buildHeaders]
  );

  const attachPeerHandlers = useCallback(
    (pc: RTCPeerConnection) => {
      pc.ontrack = (event) => {
        const stream = event.streams[0];
        if (stream && remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = stream;
          void remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const serialized = serializeIceCandidate(event.candidate);
        if (!serialized.candidate) return;
        localCandidatesBufferRef.current.push(serialized);
        if (activeCallIdRef.current) {
          void sendTrickleIce(activeCallIdRef.current, serialized);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" && phaseRef.current === "connected") {
          setVoiceError("Voice connection dropped. Please check your internet or try calling again.");
        }
      };
    },
    [sendTrickleIce]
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

  const startCall = useCallback(
    async (params?: { leadId?: string; vehicleTitle?: string }) => {
      if (phaseRef.current !== "idle") return;
      if (role === "buyer" && !authToken) {
        setVoiceError("Please start a Live Chat first so we can connect your call.");
        return;
      }

      clearVoiceError();
      setStatusMessage(null);
      primeRemoteAudioElement(remoteAudioRef.current);
      updatePhase("calling");

      try {
        const stream = await requestMicrophoneStream();
        localStreamRef.current = stream;

        const pc = new RTCPeerConnection(buildRtcConfiguration());
        pcRef.current = pc;
        localCandidatesBufferRef.current = [];
        appliedRemoteCandidatesRef.current.clear();
        remoteDescSetRef.current = false;

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        attachPeerHandlers(pc);

        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc, 1500);

        const sdpOffer = pc.localDescription?.sdp || offer.sdp || "";
        const res = await fetch(endpoint, {
          method: "POST",
          headers: buildHeaders(true),
          body: JSON.stringify({
            action: "offer",
            sdpOffer,
            candidates: localCandidatesBufferRef.current.slice(0, 35),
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
        setActiveCall(data.call);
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
      attachPeerHandlers,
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

    stopRingtone();
    clearVoiceError();
    primeRemoteAudioElement(remoteAudioRef.current);
    updatePhase("connecting");

    try {
      const stream = await requestMicrophoneStream();
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(buildRtcConfiguration());
      pcRef.current = pc;
      activeCallIdRef.current = target.callId;
      localCandidatesBufferRef.current = [];
      appliedRemoteCandidatesRef.current.clear();

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      attachPeerHandlers(pc);

      await pc.setRemoteDescription({ type: "offer", sdp: target.sdpOffer });
      remoteDescSetRef.current = true;
      await applyRemoteCandidates(pc, target.callerCandidates || []);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc, 1500);

      const sdpAnswer = pc.localDescription?.sdp || answer.sdp || "";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: buildHeaders(true),
        body: JSON.stringify({
          action: "answer",
          callId: target.callId,
          sdpAnswer,
          candidates: localCandidatesBufferRef.current.slice(0, 35),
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

      setIncomingCall(null);
      setActiveCall(data.call);
      connectedAtMsRef.current = Date.now();
      updatePhase("connected");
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
    const nextMuted = !isMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, [isMuted]);

  // Live duration timer while connected
  useEffect(() => {
    if (phase !== "connected") return;
    if (!connectedAtMsRef.current) {
      connectedAtMsRef.current = Date.now();
    }
    const timer = window.setInterval(() => {
      if (connectedAtMsRef.current) {
        setElapsedSeconds(Math.floor((Date.now() - connectedAtMsRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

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

    void pollIncoming();
    const interval = window.setInterval(pollIncoming, role === "buyer" ? 2800 : 3000);
    return () => window.clearInterval(interval);
  }, [enabled, phase, role, authToken, endpoint, buildHeaders, updatePhase]);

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
          await applyRemoteCandidates(pcRef.current, latest.calleeCandidates || []);
          setActiveCall(latest);
          connectedAtMsRef.current = Date.now();
          updatePhase("connected");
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

    const intervalMs = phase === "connected" ? 3000 : 1300;
    const interval = window.setInterval(pollCallState, intervalMs);
    return () => window.clearInterval(interval);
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
    updatePhase,
    finishLocally,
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
    requestMicPermission,
    clearVoiceError,
  };
}
