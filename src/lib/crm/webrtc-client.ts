"use client";

import type { SerializedIceCandidate } from "@/lib/crm/live-voice";

export type MobilePlatform = "android" | "ios" | "desktop";

export type MicrophonePermissionState =
  | "granted"
  | "prompt"
  | "denied"
  | "unsupported";

export type MicrophoneErrorCode =
  | "insecure_context"
  | "in_app_browser"
  | "permission_denied"
  | "os_permission_blocked"
  | "not_found"
  | "device_busy"
  | "unsupported"
  | "unknown";

export interface ClassifiedMicrophoneError {
  code: MicrophoneErrorCode;
  message: string;
  hint: string;
  canRetryPrompt: boolean;
}

export class MicrophoneAccessError extends Error {
  code: MicrophoneErrorCode;
  hint: string;
  canRetryPrompt: boolean;

  constructor(info: ClassifiedMicrophoneError) {
    super(info.message);
    this.name = "MicrophoneAccessError";
    this.code = info.code;
    this.hint = info.hint;
    this.canRetryPrompt = info.canRetryPrompt;
  }
}

/**
 * Returns WebRTC ICE server configuration using free public STUN servers,
 * plus optional self-hosted TURN relay credentials (supports a single URL or
 * comma-separated UDP/TCP/TLS URLs for strict 4G/5G/firewall traversal).
 */
export function buildRtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];

  const rawTurnUrl = process.env.NEXT_PUBLIC_WEBRTC_TURN_URL?.trim();
  if (rawTurnUrl) {
    const turnUrls = rawTurnUrl
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);

    if (turnUrls.length > 0) {
      const turnServer: RTCIceServer = {
        urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
      };
      const username = process.env.NEXT_PUBLIC_WEBRTC_TURN_USERNAME?.trim();
      const credential = process.env.NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL?.trim();
      if (username) turnServer.username = username;
      if (credential) turnServer.credential = credential;
      iceServers.push(turnServer);
    }
  }

  return {
    iceServers,
    iceCandidatePoolSize: 4,
  };
}

export function detectMobilePlatform(userAgent?: string): MobilePlatform {
  const ua =
    userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent || "" : "");
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function isInAppBrowser(userAgent?: string): boolean {
  const ua =
    userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent || "" : "");
  return /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|TikTok|BytedanceWebview|wv\)/i.test(
    ua
  );
}

export function isWebRtcAudioSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof RTCPeerConnection !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export async function queryMicrophonePermissionState(): Promise<MicrophonePermissionState> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "unsupported";
  }
  try {
    const status = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    if (
      status.state === "granted" ||
      status.state === "prompt" ||
      status.state === "denied"
    ) {
      return status.state;
    }
    return "unsupported";
  } catch {
    return "unsupported";
  }
}

/**
 * Pure helper that maps raw browser getUserMedia failures into accurate,
 * mobile-aware recovery instructions (distinguishing silent OS blocks,
 * previously denied Chrome/Safari site permissions, and in-app WebViews).
 */
export function classifyMicrophoneError(params: {
  errorName: string;
  errorMessage?: string;
  platform: MobilePlatform;
  inAppBrowser: boolean;
  permissionState: MicrophonePermissionState;
  isSecureContext: boolean;
}): ClassifiedMicrophoneError {
  const { errorName, platform, inAppBrowser, permissionState, isSecureContext } = params;

  if (!isSecureContext) {
    return {
      code: "insecure_context",
      message: "Live voice calls require a secure HTTPS connection.",
      hint: "Open the site via https:// to enable microphone access.",
      canRetryPrompt: false,
    };
  }

  if (inAppBrowser && (errorName === "NotAllowedError" || errorName === "PermissionDeniedError" || errorName === "SecurityError")) {
    return {
      code: "in_app_browser",
      message: "In-app browsers block microphone popups.",
      hint:
        platform === "ios"
          ? "Tap the Safari / Compass icon to open this page in Safari, then tap Call."
          : "Tap the menu (⋮) and choose 'Open in Chrome', then tap Call.",
      canRetryPrompt: false,
    };
  }

  if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
    if (permissionState === "denied") {
      return {
        code: "permission_denied",
        message: "Microphone is blocked for this site.",
        hint:
          platform === "android"
            ? "Android: Open Chrome → ⋮ → Settings → Site settings → Microphone → Allow this site (and Phone Settings → Apps → Chrome → Permissions → Microphone → Allow)."
            : platform === "ios"
            ? "iPhone: Open iPhone Settings → Safari → Microphone → Allow, then reopen the app."
            : "Click the lock/tune icon next to the address bar → Microphone → Allow, then reload.",
        canRetryPrompt: true,
      };
    }

    // Browser did NOT show a prompt even though site permission wasn't explicitly denied
    // (common on Android when Chrome's own OS-level Microphone permission is off, or user dismissed it).
    return {
      code: "os_permission_blocked",
      message: "Browser could not open the microphone prompt.",
      hint:
        platform === "android"
          ? "Web apps share Chrome's permission: open Phone Settings → Apps → Chrome → Permissions → Microphone → Allow, then tap 'Allow Microphone' below."
          : platform === "ios"
          ? "Web apps share Safari's permission: open iPhone Settings → Safari → Microphone → Allow, then tap 'Allow Microphone' below."
          : "Check your browser or OS privacy settings to allow microphone access, then tap 'Allow Microphone' below.",
      canRetryPrompt: true,
    };
  }

  if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
    return {
      code: "not_found",
      message: "No microphone was detected on this device.",
      hint: "Check that a microphone or headset is connected and try again.",
      canRetryPrompt: true,
    };
  }

  if (errorName === "NotReadableError" || errorName === "TrackStartError") {
    return {
      code: "device_busy",
      message: "Microphone is busy in another app.",
      hint: "Close any other call or voice recorder app and tap Retry.",
      canRetryPrompt: true,
    };
  }

  return {
    code: "unknown",
    message: "Could not access microphone for live voice call.",
    hint:
      platform === "android"
        ? "Check Phone Settings → Apps → Chrome → Permissions → Microphone → Allow."
        : platform === "ios"
        ? "Check iPhone Settings → Safari → Microphone → Allow."
        : "Allow microphone access in your browser settings and try again.",
    canRetryPrompt: true,
  };
}

/**
 * Minimal valid 44-byte silent PCM WAV data URI used solely to unlock/bless
 * `<audio>` playback synchronously inside a user tap on iOS Safari & Android Chrome.
 */
export const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

/**
 * Unlocks/primes the remote `<audio>` element synchronously inside a user tap
 * so mobile Safari & Chrome do not reject incoming WebRTC voice playback once
 * `getUserMedia` + signaling finish asynchronously seconds later.
 */
export function primeRemoteAudioElement(el: HTMLAudioElement | null): void {
  if (!el) return;
  try {
    el.muted = false;
    el.volume = 1;
    el.autoplay = true;
    if (!el.srcObject) {
      el.src = SILENT_WAV_DATA_URI;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Non-fatal if browser defers until real stream arrives
        });
      }
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Builds or updates a persistent remote MediaStream from `RTCTrackEvent`.
 * Handles browsers where `event.streams` is empty (`[]`) by wrapping `event.track`
 * into a MediaStream directly, and guarantees `track.enabled = true`.
 */
export function resolveRemoteAudioStream(
  existingStream: MediaStream | null,
  eventStreams: readonly MediaStream[] | undefined,
  track: MediaStreamTrack | null | undefined
): MediaStream | null {
  if (track) {
    try {
      track.enabled = true;
    } catch {
      // Ignore readonly track environments
    }
  }

  const candidateStream = eventStreams && eventStreams.length > 0 ? eventStreams[0] : null;
  if (candidateStream) {
    if (track && typeof candidateStream.getTracks === "function") {
      const alreadyIncluded = candidateStream.getTracks().some((t) => t.id === track.id);
      if (!alreadyIncluded && typeof candidateStream.addTrack === "function") {
        candidateStream.addTrack(track);
      }
    }
    return candidateStream;
  }

  if (!track) return existingStream;

  if (existingStream && typeof existingStream.getTracks === "function") {
    const alreadyIncluded = existingStream.getTracks().some((t) => t.id === track.id);
    if (!alreadyIncluded && typeof existingStream.addTrack === "function") {
      existingStream.addTrack(track);
    }
    return existingStream;
  }

  if (typeof MediaStream !== "undefined") {
    return new MediaStream([track]);
  }

  return existingStream;
}

/**
 * Attaches the remote WebRTC MediaStream to `<audio>` (clearing any silent prime `src`)
 * and attempts playback, reporting explicitly whether autoplay was blocked.
 */
export async function attachRemoteStreamToAudioElement(
  el: HTMLAudioElement | null,
  stream: MediaStream | null
): Promise<{ playing: boolean; blocked: boolean }> {
  if (!el || !stream) {
    return { playing: false, blocked: false };
  }

  try {
    if (el.getAttribute("src")) {
      try {
        el.pause();
      } catch {
        // Ignore pause error during src swap
      }
      el.removeAttribute("src");
    }

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }

    el.muted = false;
    el.volume = 1;

    const playResult = el.play();
    if (playResult && typeof playResult.then === "function") {
      await playResult;
    }

    return { playing: !el.paused, blocked: el.paused };
  } catch {
    return { playing: false, blocked: true };
  }
}

/**
 * Ensures all audio transceivers negotiate two-way (`sendrecv`) media under
 * Unified Plan so neither offer nor answer can slip into `sendonly`/`recvonly`.
 */
export function ensureBidirectionalAudioTransceivers(pc: RTCPeerConnection): void {
  if (typeof pc.getTransceivers !== "function") return;
  try {
    for (const transceiver of pc.getTransceivers()) {
      const kind =
        transceiver.receiver?.track?.kind || transceiver.sender?.track?.kind || "";
      if (kind === "audio" && transceiver.direction !== "sendrecv") {
        transceiver.direction = "sendrecv";
      }
    }
  } catch {
    // Ignore on browsers without mutable transceiver direction
  }
}

/**
 * Filters buffered ICE candidates down to unique entries not yet transmitted to the server.
 */
export function collectUnsentCandidates(
  buffered: SerializedIceCandidate[],
  sentCandidates: Set<string>,
  limit = 35
): SerializedIceCandidate[] {
  const batch: SerializedIceCandidate[] = [];
  const batchSeen = new Set<string>();
  for (const item of buffered) {
    const key = item?.candidate?.trim();
    if (!key || sentCandidates.has(key) || batchSeen.has(key)) continue;
    batchSeen.add(key);
    batch.push(item);
    if (batch.length >= limit) break;
  }
  return batch;
}

/**
 * Acquires clean voice-optimized microphone audio directly inside the active user
 * gesture (never awaiting permissions.query beforehand, which can expire iOS Safari activation).
 */
export async function requestMicrophoneStream(): Promise<MediaStream> {
  const platform = detectMobilePlatform();
  const inApp = isInAppBrowser();
  const secure = typeof window !== "undefined" ? Boolean(window.isSecureContext) : true;

  if (!secure) {
    throw new MicrophoneAccessError(
      classifyMicrophoneError({
        errorName: "SecurityError",
        platform,
        inAppBrowser: inApp,
        permissionState: "unsupported",
        isSecureContext: false,
      })
    );
  }

  if (!isWebRtcAudioSupported()) {
    throw new MicrophoneAccessError({
      code: "unsupported",
      message: "This browser does not support in-app live voice calls.",
      hint:
        platform === "ios"
          ? "Open this site in Safari (iOS 14.3+) to place live voice calls."
          : "Open this site in Google Chrome or Edge to place live voice calls.",
      canRetryPrompt: false,
    });
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    stream.getAudioTracks().forEach((track) => {
      track.enabled = true;
    });
    return stream;
  } catch (primaryErr) {
    const primaryName = primaryErr instanceof Error ? primaryErr.name : "";

    // Some Android/iOS WebViews reject audio constraint objects; retry with plain { audio: true }
    if (
      primaryName === "OverconstrainedError" ||
      primaryName === "ConstraintNotSatisfiedError" ||
      primaryName === "TypeError"
    ) {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        fallbackStream.getAudioTracks().forEach((track) => {
          track.enabled = true;
        });
        return fallbackStream;
      } catch (fallbackErr) {
        const permState = await queryMicrophonePermissionState();
        throw new MicrophoneAccessError(
          classifyMicrophoneError({
            errorName: fallbackErr instanceof Error ? fallbackErr.name : "UnknownError",
            errorMessage: fallbackErr instanceof Error ? fallbackErr.message : undefined,
            platform,
            inAppBrowser: inApp,
            permissionState: permState,
            isSecureContext: secure,
          })
        );
      }
    }

    const permState = await queryMicrophonePermissionState();
    throw new MicrophoneAccessError(
      classifyMicrophoneError({
        errorName: primaryName || "UnknownError",
        errorMessage: primaryErr instanceof Error ? primaryErr.message : undefined,
        platform,
        inAppBrowser: inApp,
        permissionState: permState,
        isSecureContext: secure,
      })
    );
  }
}

/**
 * Directly requests microphone permission on a user button tap and immediately
 * stops the test tracks once granted, allowing users to unlock mic access cleanly.
 */
export async function testAndRequestMicrophonePermission(): Promise<void> {
  const stream = await requestMicrophoneStream();
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore cleanup errors
    }
  });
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
