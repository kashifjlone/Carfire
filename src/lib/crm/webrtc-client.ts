"use client";

import type { SerializedIceCandidate } from "@/lib/crm/live-voice";

/**
 * Returns WebRTC ICE server configuration using free public STUN servers,
 * plus optional TURN relay credentials when configured in env vars.
 */
export function buildRtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];

  const turnUrl = process.env.NEXT_PUBLIC_WEBRTC_TURN_URL?.trim();
  if (turnUrl) {
    const turnServer: RTCIceServer = { urls: turnUrl };
    const username = process.env.NEXT_PUBLIC_WEBRTC_TURN_USERNAME?.trim();
    const credential = process.env.NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL?.trim();
    if (username) turnServer.username = username;
    if (credential) turnServer.credential = credential;
    iceServers.push(turnServer);
  }

  return {
    iceServers,
    iceCandidatePoolSize: 4,
  };
}

export function isWebRtcAudioSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof RTCPeerConnection !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

/**
 * Acquires clean voice-optimized microphone audio.
 */
export async function requestMicrophoneStream(): Promise<MediaStream> {
  if (!isWebRtcAudioSupported()) {
    throw new Error(
      "Your browser does not support live voice calling (HTTPS + microphone required)."
    );
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      throw new Error(
        "Microphone permission was denied. Please allow mic access in your browser and try again."
      );
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      throw new Error("No microphone was detected on this device.");
    }
    throw new Error("Could not access microphone for live voice call.");
  }
}

/**
 * Waits for ICE gathering to finish (or up to `timeoutMs`) so primary host/srflx
 * candidates are bundled right inside the SDP offer/answer for instant connection.
 */
export async function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs = 1800
): Promise<void> {
  if (pc.iceGatheringState === "complete") return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onStateChange);
      resolve();
    };
    const onStateChange = () => {
      if (pc.iceGatheringState === "complete") {
        done();
      }
    };
    const timer = setTimeout(done, timeoutMs);
    pc.addEventListener("icegatheringstatechange", onStateChange);
  });
}

export function serializeIceCandidate(
  candidate: RTCIceCandidate
): SerializedIceCandidate {
  const json = typeof candidate.toJSON === "function" ? candidate.toJSON() : candidate;
  return {
    candidate: json.candidate || "",
    sdpMid: json.sdpMid ?? null,
    sdpMLineIndex: json.sdpMLineIndex ?? null,
    usernameFragment: json.usernameFragment ?? null,
  };
}

/**
 * Plays a gentle synthesized incoming ringtone or outgoing ringback tone using
 * the Web Audio API (no external audio assets needed). Returns a cleanup stop fn.
 */
export function startVoiceRingtone(mode: "incoming" | "outgoing"): () => void {
  if (typeof window === "undefined") return () => {};
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  let stopped = false;
  let audioCtx: AudioContext | null = null;

  const playPulse = () => {
    if (stopped) return;
    try {
      if (!audioCtx) {
        audioCtx = new AudioCtx();
      }
      if (audioCtx.state === "suspended") {
        void audioCtx.resume();
      }
      const now = audioCtx.currentTime;
      const gain = audioCtx.createGain();
      gain.connect(audioCtx.destination);

      if (mode === "incoming") {
        // Dual-tone pleasant soft telephone chime
        const osc1 = audioCtx.createOscillator();
        const osc2 = audioCtx.createOscillator();
        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(523.25, now); // C5
        osc2.frequency.setValueAtTime(659.25, now); // E5
        osc1.frequency.setValueAtTime(659.25, now + 0.22); // E5
        osc2.frequency.setValueAtTime(783.99, now + 0.22); // G5

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.07, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        osc1.connect(gain);
        osc2.connect(gain);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.58);
        osc2.stop(now + 0.58);
      } else {
        // Australian-style gentle ringback tone (400Hz + 450Hz brief cadence)
        const osc1 = audioCtx.createOscillator();
        const osc2 = audioCtx.createOscillator();
        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(400, now);
        osc2.frequency.setValueAtTime(450, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.035, now + 0.03);
        gain.gain.setValueAtTime(0.035, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

        osc1.connect(gain);
        osc2.connect(gain);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.45);
        osc2.stop(now + 0.45);
      }
    } catch {
      // Browser autoplay restriction before user interaction — ignore gracefully
    }
  };

  playPulse();
  const interval = window.setInterval(playPulse, mode === "incoming" ? 2200 : 2800);

  return () => {
    stopped = true;
    window.clearInterval(interval);
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  };
}
