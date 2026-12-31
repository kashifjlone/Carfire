import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { broadcastVoiceSignal } from "@/lib/realtime/publish";
import { resolvePublicDealershipIdByHost } from "@/lib/website/tenant-public";
import { verifyLiveChatToken } from "@/lib/crm/live-chat";
import {
  buildFinalizedVoiceDetails,
  buildVoiceCallNote,
  extractVoiceSnapshot,
  isVoiceCallStaleRinging,
  mergeUniqueCandidates,
  VoiceSignalRequestSchema,
  type LiveVoiceCallDetails,
  type SerializedIceCandidate,
} from "@/lib/crm/live-voice";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}

async function authenticateBuyerVoiceRequest(request: Request) {
  const token = verifyLiveChatToken(extractBearerToken(request));
  if (!token) {
    return {
      error: NextResponse.json(
        { success: false, error: "Live chat session expired. Please reconnect." },
        { status: 401 }
      ),
    };
  }

  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const hostDealershipId = await resolvePublicDealershipIdByHost(host);

  if (token.dealershipId !== hostDealershipId) {
    return {
      error: NextResponse.json(
        { success: false, error: "Session does not match this dealership." },
        { status: 403 }
      ),
    };
  }

  return { token };
}

/**
 * GET /api/public/live-voice
 * - With `?callId=<uuid>`: returns latest WebRTC signaling state for that call.
 * - Without `callId`: checks if the dealership is currently ringing this buyer.
 */
export async function GET(request: Request) {
  const auth = await authenticateBuyerVoiceRequest(request);
  if ("error" in auth) return auth.error;
  const { token } = auth;

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json({ success: true, call: null, incomingCall: null });
  }

  const url = new URL(request.url);
  const callId = url.searchParams.get("callId")?.trim() || "";

  if (callId) {
    if (!UUID_REGEX.test(callId)) {
      return NextResponse.json({ success: false, error: "Invalid call ID." }, { status: 400 });
    }

    const { data: row, error } = await admin
      .from("lead_activities")
      .select("id, lead_id, details, created_at")
      .eq("id", callId)
      .eq("dealership_id", token.dealershipId)
      .eq("lead_id", token.leadId)
      .maybeSingle();

    if (error || !row) {
      return NextResponse.json({ success: true, call: null });
    }

    const details = (row.details || {}) as Record<string, unknown>;
    if (isVoiceCallStaleRinging(details)) {
      const finalized = buildFinalizedVoiceDetails(details, { reason: "missed" });
      await admin
        .from("lead_activities")
        .update({ details: finalized })
        .eq("id", row.id)
        .eq("dealership_id", token.dealershipId);
      return NextResponse.json({
        success: true,
        call: extractVoiceSnapshot({
          id: String(row.id),
          lead_id: String(row.lead_id),
          details: finalized as unknown as Record<string, unknown>,
          created_at: String(row.created_at),
        }),
      });
    }

    return NextResponse.json({
      success: true,
      call: extractVoiceSnapshot({
        id: String(row.id),
        lead_id: String(row.lead_id),
        details,
        created_at: String(row.created_at),
      }),
    });
  }

  // Poll for incoming dealer-initiated ringing calls for this buyer's lead
  const recentCutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
  const { data: rows } = await admin
    .from("lead_activities")
    .select("id, lead_id, details, created_at")
    .eq("dealership_id", token.dealershipId)
    .eq("lead_id", token.leadId)
    .eq("activity_type", "call_logged")
    .gte("created_at", recentCutoff)
    .order("created_at", { ascending: false })
    .limit(6);

  for (const row of rows || []) {
    const details = (row.details || {}) as Record<string, unknown>;
    if (details.channel !== "web_voice" || details.voiceState !== "ringing") continue;
    if (isVoiceCallStaleRinging(details)) {
      const finalized = buildFinalizedVoiceDetails(details, { reason: "missed" });
      await admin
        .from("lead_activities")
        .update({ details: finalized })
        .eq("id", row.id)
        .eq("dealership_id", token.dealershipId);
      continue;
    }
    if (details.initiator === "dealer") {
      return NextResponse.json({
        success: true,
        incomingCall: extractVoiceSnapshot({
          id: String(row.id),
          lead_id: String(row.lead_id),
          details,
          created_at: String(row.created_at),
        }),
      });
    }
  }

  return NextResponse.json({ success: true, incomingCall: null });
}

/**
 * POST /api/public/live-voice
 * Handles buyer-side WebRTC signaling: offer, answer, trickle ice, and end/decline.
 */
export async function POST(request: Request) {
  const auth = await authenticateBuyerVoiceRequest(request);
  if ("error" in auth) return auth.error;
  const { token } = auth;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = VoiceSignalRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Invalid voice signal." },
      { status: 400 }
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json(
      { success: false, error: "Voice service unavailable." },
      { status: 503 }
    );
  }

  const payload = parsed.data;
  const nowIso = new Date().toISOString();

  if (payload.action === "offer") {
    const { data: dealer } = await admin
      .from("dealerships")
      .select("name")
      .eq("id", token.dealershipId)
      .maybeSingle();

    const dealerName = String(dealer?.name || "Dealership Team");
    const details: LiveVoiceCallDetails = {
      channel: "web_voice",
      voiceState: "ringing",
      initiator: "buyer",
      callerName: token.buyerName,
      dealerName,
      vehicleTitle: payload.vehicleTitle || undefined,
      sdpOffer: payload.sdpOffer,
      sdpAnswer: null,
      callerCandidates: payload.candidates || [],
      calleeCandidates: [],
      startedAt: nowIso,
      connectedAt: null,
      endedAt: null,
      durationSeconds: 0,
      outcome: "no_answer",
      note: buildVoiceCallNote({ initiator: "buyer", state: "ringing" }),
    };

    const { data: inserted, error } = await admin
      .from("lead_activities")
      .insert({
        dealership_id: token.dealershipId,
        lead_id: token.leadId,
        activity_type: "call_logged",
        details,
      })
      .select("id, lead_id, details, created_at")
      .single();

    if (error || !inserted) {
      return NextResponse.json(
        { success: false, error: "Failed to initiate live voice call." },
        { status: 500 }
      );
    }

    await admin
      .from("leads")
      .update({ updated_at: nowIso })
      .eq("id", token.leadId)
      .eq("dealership_id", token.dealershipId);

    void broadcastVoiceSignal({
      dealershipId: token.dealershipId,
      leadId: token.leadId,
      callId: String(inserted.id),
      voiceState: "ringing",
      initiator: "buyer",
    });

    return NextResponse.json({
      success: true,
      call: extractVoiceSnapshot({
        id: String(inserted.id),
        lead_id: String(inserted.lead_id),
        details: (inserted.details || {}) as Record<string, unknown>,
        created_at: String(inserted.created_at),
      }),
    });
  }

  // All remaining actions operate on an existing callId owned by this (dealership, lead)
  const { data: existingRow, error: fetchError } = await admin
    .from("lead_activities")
    .select("id, lead_id, details, created_at")
    .eq("id", payload.callId)
    .eq("dealership_id", token.dealershipId)
    .eq("lead_id", token.leadId)
    .maybeSingle();

  if (fetchError || !existingRow) {
    return NextResponse.json({ success: false, error: "Voice call not found." }, { status: 404 });
  }

  const existingDetails = (existingRow.details || {}) as Record<string, unknown>;
  if (existingDetails.channel !== "web_voice") {
    return NextResponse.json({ success: false, error: "Invalid voice call record." }, { status: 400 });
  }

  if (payload.action === "answer") {
    if (existingDetails.voiceState !== "ringing") {
      return NextResponse.json(
        { success: false, error: "Call is no longer ringing." },
        { status: 409 }
      );
    }

    const updatedDetails: LiveVoiceCallDetails = {
      channel: "web_voice",
      voiceState: "connected",
      initiator: existingDetails.initiator === "dealer" ? "dealer" : "buyer",
      callerName: String(existingDetails.callerName || token.buyerName),
      dealerName: String(existingDetails.dealerName || "Dealership Team"),
      vehicleTitle:
        typeof existingDetails.vehicleTitle === "string"
          ? existingDetails.vehicleTitle
          : undefined,
      sdpOffer: typeof existingDetails.sdpOffer === "string" ? existingDetails.sdpOffer : null,
      sdpAnswer: payload.sdpAnswer,
      callerCandidates: Array.isArray(existingDetails.callerCandidates)
        ? (existingDetails.callerCandidates as SerializedIceCandidate[])
        : [],
      calleeCandidates: mergeUniqueCandidates(
        Array.isArray(existingDetails.calleeCandidates)
          ? (existingDetails.calleeCandidates as SerializedIceCandidate[])
          : [],
        payload.candidates || []
      ),
      startedAt: String(existingDetails.startedAt || existingRow.created_at),
      connectedAt: nowIso,
      endedAt: null,
      durationSeconds: 0,
      outcome: "answered",
      note: buildVoiceCallNote({
        initiator: existingDetails.initiator === "dealer" ? "dealer" : "buyer",
        state: "connected",
      }),
    };

    const { error: updateErr } = await admin
      .from("lead_activities")
      .update({ details: updatedDetails })
      .eq("id", existingRow.id)
      .eq("dealership_id", token.dealershipId);

    if (updateErr) {
      return NextResponse.json({ success: false, error: "Failed to answer call." }, { status: 500 });
    }

    void broadcastVoiceSignal({
      dealershipId: token.dealershipId,
      leadId: token.leadId,
      callId: String(existingRow.id),
      voiceState: "connected",
      initiator: updatedDetails.initiator,
    });

    return NextResponse.json({
      success: true,
      call: extractVoiceSnapshot({
        id: String(existingRow.id),
        lead_id: String(existingRow.lead_id),
        details: updatedDetails as unknown as Record<string, unknown>,
        created_at: String(existingRow.created_at),
      }),
    });
  }

  if (payload.action === "ice") {
    if (
      existingDetails.voiceState !== "ringing" &&
      existingDetails.voiceState !== "connected"
    ) {
      return NextResponse.json({ success: true, ignored: true });
    }
    const isBuyerInitiator = existingDetails.initiator === "buyer";
    const field = isBuyerInitiator ? "callerCandidates" : "calleeCandidates";
    const current = Array.isArray(existingDetails[field])
      ? (existingDetails[field] as SerializedIceCandidate[])
      : [];
    const merged = mergeUniqueCandidates(current, payload.candidates);
    if (merged.length === current.length) {
      return NextResponse.json({ success: true });
    }
    const updated = { ...existingDetails, [field]: merged };

    await admin
      .from("lead_activities")
      .update({ details: updated })
      .eq("id", existingRow.id)
      .eq("dealership_id", token.dealershipId);

    void broadcastVoiceSignal({
      dealershipId: token.dealershipId,
      leadId: token.leadId,
      callId: String(existingRow.id),
      voiceState: String(existingDetails.voiceState || "ringing"),
    });

    return NextResponse.json({ success: true });
  }

  // action === "end"
  const finalized = buildFinalizedVoiceDetails(existingDetails, {
    reason: payload.reason,
    durationSeconds: payload.durationSeconds,
    endedAtIso: nowIso,
  });

  await admin
    .from("lead_activities")
    .update({ details: finalized })
    .eq("id", existingRow.id)
    .eq("dealership_id", token.dealershipId);

  void broadcastVoiceSignal({
    dealershipId: token.dealershipId,
    leadId: token.leadId,
    callId: String(existingRow.id),
    voiceState: finalized.voiceState,
  });

  return NextResponse.json({
    success: true,
    call: extractVoiceSnapshot({
      id: String(existingRow.id),
      lead_id: String(existingRow.lead_id),
      details: finalized as unknown as Record<string, unknown>,
      created_at: String(existingRow.created_at),
    }),
  });
}
