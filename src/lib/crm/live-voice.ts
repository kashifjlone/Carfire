import { z } from "zod";

export type VoiceCallState =
  | "ringing"
  | "connected"
  | "ended"
  | "declined"
  | "missed"
  | "cancelled";

export type VoiceCallInitiator = "buyer" | "dealer";

export interface SerializedIceCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export interface LiveVoiceCallDetails {
  channel: "web_voice";
  voiceState: VoiceCallState;
  initiator: VoiceCallInitiator;
  callerName: string;
  dealerName: string;
  vehicleTitle?: string;
  sdpOffer?: string | null;
  sdpAnswer?: string | null;
  callerCandidates?: SerializedIceCandidate[];
  calleeCandidates?: SerializedIceCandidate[];
  startedAt: string;
  connectedAt?: string | null;
  endedAt?: string | null;
  durationSeconds: number;
  outcome: "answered" | "no_answer";
  note: string;
}

export interface LiveVoiceCallSnapshot {
  callId: string;
  leadId: string;
  voiceState: VoiceCallState;
  initiator: VoiceCallInitiator;
  callerName: string;
  dealerName: string;
  vehicleTitle?: string;
  sdpOffer?: string | null;
  sdpAnswer?: string | null;
  callerCandidates: SerializedIceCandidate[];
  calleeCandidates: SerializedIceCandidate[];
  startedAt: string;
  connectedAt?: string | null;
  endedAt?: string | null;
  durationSeconds: number;
}

/** Calls left ringing longer than 75 seconds are treated as missed. */
export const VOICE_RING_TIMEOUT_MS = 75_000;

export const IceCandidateSchema = z.object({
  candidate: z.string().max(2000),
  sdpMid: z.string().max(128).nullable().optional(),
  sdpMLineIndex: z.number().int().min(0).max(64).nullable().optional(),
  usernameFragment: z.string().max(128).nullable().optional(),
});

export const VoiceOfferActionSchema = z.object({
  action: z.literal("offer"),
  sdpOffer: z.string().min(20).max(32_000),
  candidates: z.array(IceCandidateSchema).max(40).optional(),
  vehicleTitle: z.string().trim().max(180).optional(),
  leadId: z.string().uuid().optional(),
});

export const VoiceAnswerActionSchema = z.object({
  action: z.literal("answer"),
  callId: z.string().uuid(),
  sdpAnswer: z.string().min(20).max(32_000),
  candidates: z.array(IceCandidateSchema).max(40).optional(),
});

export const VoiceIceActionSchema = z.object({
  action: z.literal("ice"),
  callId: z.string().uuid(),
  candidates: z.array(IceCandidateSchema).min(1).max(40),
});

export const VoiceEndActionSchema = z.object({
  action: z.literal("end"),
  callId: z.string().uuid(),
  reason: z.enum(["ended", "declined", "missed", "cancelled"]).default("ended"),
  durationSeconds: z.number().int().min(0).max(14_400).optional(),
});

export const VoiceSignalRequestSchema = z.discriminatedUnion("action", [
  VoiceOfferActionSchema,
  VoiceAnswerActionSchema,
  VoiceIceActionSchema,
  VoiceEndActionSchema,
]);

export function formatVoiceDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function buildVoiceCallNote(params: {
  initiator: VoiceCallInitiator;
  state: VoiceCallState;
  durationSeconds?: number;
  callerName?: string;
}): string {
  const dirLabel = params.initiator === "buyer" ? "Inbound" : "Outbound";
  if (params.state === "ringing") {
    return `Live Voice Call (${dirLabel}) • Ringing...`;
  }
  if (params.state === "connected") {
    return `Live Voice Call (${dirLabel}) • Connected`;
  }
  if (params.state === "declined") {
    return `Live Voice Call (${dirLabel}) • Declined`;
  }
  if (params.state === "missed") {
    return `Live Voice Call (${dirLabel}) • Missed`;
  }
  if (params.state === "cancelled") {
    return `Live Voice Call (${dirLabel}) • Cancelled`;
  }

  const secs = Math.max(0, Math.floor(params.durationSeconds || 0));
  if (secs > 0) {
    return `Live Voice Call (${dirLabel}) • Answered • ${formatVoiceDuration(secs)}`;
  }
  return `Live Voice Call (${dirLabel}) • Ended`;
}

export function isVoiceCallStaleRinging(
  details: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!details || details.channel !== "web_voice" || details.voiceState !== "ringing") {
    return false;
  }
  const startedAt = typeof details.startedAt === "string" ? details.startedAt : "";
  const startedMs = new Date(startedAt).getTime();
  if (Number.isNaN(startedMs)) return true;
  return nowMs - startedMs > VOICE_RING_TIMEOUT_MS;
}

/**
 * Strips raw SDP/ICE signaling fields once a call ends so DB rows remain compact
 * and do not retain transient client network candidates.
 */
export function buildFinalizedVoiceDetails(
  existing: Record<string, unknown>,
  params: {
    reason: "ended" | "declined" | "missed" | "cancelled";
    durationSeconds?: number;
    endedAtIso?: string;
  }
): LiveVoiceCallDetails {
  const initiator: VoiceCallInitiator =
    existing.initiator === "dealer" ? "dealer" : "buyer";
  const wasConnected =
    existing.voiceState === "connected" || Boolean(existing.connectedAt);

  let computedSeconds =
    typeof params.durationSeconds === "number" && params.durationSeconds >= 0
      ? Math.floor(params.durationSeconds)
      : 0;

  const endedAt = params.endedAtIso || new Date().toISOString();
  if (computedSeconds === 0 && wasConnected && typeof existing.connectedAt === "string") {
    const startMs = new Date(existing.connectedAt).getTime();
    const endMs = new Date(endedAt).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
      computedSeconds = Math.round((endMs - startMs) / 1000);
    }
  }

  const finalState: VoiceCallState = wasConnected ? "ended" : params.reason;
  const outcome: "answered" | "no_answer" = wasConnected ? "answered" : "no_answer";

  return {
    channel: "web_voice",
    voiceState: finalState,
    initiator,
    callerName: String(existing.callerName || "Buyer"),
    dealerName: String(existing.dealerName || "Dealership Team"),
    vehicleTitle:
      typeof existing.vehicleTitle === "string" && existing.vehicleTitle.trim()
        ? existing.vehicleTitle.trim()
        : undefined,
    startedAt: String(existing.startedAt || endedAt),
    connectedAt: typeof existing.connectedAt === "string" ? existing.connectedAt : null,
    endedAt,
    durationSeconds: wasConnected ? computedSeconds : 0,
    outcome,
    note: buildVoiceCallNote({
      initiator,
      state: finalState,
      durationSeconds: wasConnected ? computedSeconds : 0,
    }),
  };
}

export function extractVoiceSnapshot(row: {
  id: string;
  lead_id: string;
  details: Record<string, unknown> | null;
  created_at: string;
}): LiveVoiceCallSnapshot | null {
  const details = row.details;
  if (!details || details.channel !== "web_voice") return null;

  const rawState = String(details.voiceState || "ended") as VoiceCallState;
  const validStates: VoiceCallState[] = [
    "ringing",
    "connected",
    "ended",
    "declined",
    "missed",
    "cancelled",
  ];
  const voiceState = validStates.includes(rawState) ? rawState : "ended";

  return {
    callId: String(row.id),
    leadId: String(row.lead_id),
    voiceState,
    initiator: details.initiator === "dealer" ? "dealer" : "buyer",
    callerName: String(details.callerName || "Buyer"),
    dealerName: String(details.dealerName || "Dealership Team"),
    vehicleTitle:
      typeof details.vehicleTitle === "string" && details.vehicleTitle.trim()
        ? details.vehicleTitle.trim()
        : undefined,
    sdpOffer: typeof details.sdpOffer === "string" ? details.sdpOffer : null,
    sdpAnswer: typeof details.sdpAnswer === "string" ? details.sdpAnswer : null,
    callerCandidates: Array.isArray(details.callerCandidates)
      ? (details.callerCandidates as SerializedIceCandidate[])
      : [],
    calleeCandidates: Array.isArray(details.calleeCandidates)
      ? (details.calleeCandidates as SerializedIceCandidate[])
      : [],
    startedAt: String(details.startedAt || row.created_at),
    connectedAt: typeof details.connectedAt === "string" ? details.connectedAt : null,
    endedAt: typeof details.endedAt === "string" ? details.endedAt : null,
    durationSeconds:
      typeof details.durationSeconds === "number" ? details.durationSeconds : 0,
  };
}

export function mergeUniqueCandidates(
  existing: SerializedIceCandidate[],
  incoming: SerializedIceCandidate[],
  maxCount = 50
): SerializedIceCandidate[] {
  const seen = new Set(existing.map((c) => c.candidate));
  const merged = [...existing];
  for (const item of incoming) {
    if (!item?.candidate || seen.has(item.candidate)) continue;
    seen.add(item.candidate);
    merged.push(item);
    if (merged.length >= maxCount) break;
  }
  return merged;
}
