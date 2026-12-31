import { NextResponse } from "next/server";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { broadcastVoiceSignal } from "@/lib/realtime/publish";
import {
  buildFinalizedVoiceDetails,
  buildVoiceCallNote,
  extractVoiceSnapshot,
  isVoiceCallStaleRinging,
  mergeUniqueCandidates,
  VoiceSignalRequestSchema,
  type LiveVoiceCallDetails,
  type LiveVoiceCallSnapshot,
  type SerializedIceCandidate,
} from "@/lib/crm/live-voice";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/admin/live-voice
 * - With `?callId=<uuid>`: returns latest WebRTC signaling snapshot for an active call.
 * - Without `callId`: returns active ringing incoming buyer calls for this dealership.
 */
export async function GET(request: Request) {
  const ctx = await getAuthenticatedTenantContext();
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], ctx.dealershipId);
  if (!rbac.authorized) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json({ success: true, call: null, incomingCalls: [] });
  }

  const url = new URL(request.url);
  const callId = url.searchParams.get("callId")?.trim() || "";

  if (callId) {
    if (!UUID_REGEX.test(callId)) {
      return NextResponse.json({ success: false, error: "Invalid call ID." }, { status: 400 });
    }

    const { data: row } = await admin
      .from("lead_activities")
      .select("id, lead_id, details, created_at")
      .eq("id", callId)
      .eq("dealership_id", ctx.dealershipId)
      .maybeSingle();

    if (!row) {
      return NextResponse.json({ success: true, call: null });
    }

    const details = (row.details || {}) as Record<string, unknown>;
    if (isVoiceCallStaleRinging(details)) {
      const finalized = buildFinalizedVoiceDetails(details, { reason: "missed" });
      await admin
        .from("lead_activities")
        .update({ details: finalized })
        .eq("id", row.id)
        .eq("dealership_id", ctx.dealershipId);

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

  // Poll for incoming buyer-initiated ringing calls across this dealership
  const recentCutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
  const { data: rows } = await admin
    .from("lead_activities")
    .select("id, lead_id, details, created_at")
    .eq("dealership_id", ctx.dealershipId)
    .eq("activity_type", "call_logged")
    .gte("created_at", recentCutoff)
    .order("created_at", { ascending: false })
    .limit(15);

  const incomingCalls: LiveVoiceCallSnapshot[] = [];
  for (const row of rows || []) {
    const details = (row.details || {}) as Record<string, unknown>;
    if (details.channel !== "web_voice" || details.voiceState !== "ringing") continue;

    if (isVoiceCallStaleRinging(details)) {
      const finalized = buildFinalizedVoiceDetails(details, { reason: "missed" });
      await admin
        .from("lead_activities")
        .update({ details: finalized })
        .eq("id", row.id)
        .eq("dealership_id", ctx.dealershipId);
      continue;
    }

    if (details.initiator === "buyer") {
      const snap = extractVoiceSnapshot({
        id: String(row.id),
        lead_id: String(row.lead_id),
        details,
        created_at: String(row.created_at),
      });
      if (snap) incomingCalls.push(snap);
    }
  }

  return NextResponse.json({
    success: true,
    incomingCalls,
  });
}

/**
 * POST /api/admin/live-voice
 * Handles CRM staff-side WebRTC signaling: offer (call buyer), answer, trickle ice, end/decline.
 */
export async function POST(request: Request) {
  const ctx = await getAuthenticatedTenantContext();
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], ctx.dealershipId);
  if (!rbac.authorized) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (ctx.isSupportView) {
    return NextResponse.json(
      { success: false, error: "Voice calls are disabled in Read-Only Support View." },
      { status: 403 }
    );
  }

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
    if (!payload.leadId || !UUID_REGEX.test(payload.leadId)) {
      return NextResponse.json(
        { success: false, error: "A valid lead ID is required to start an in-app voice call." },
        { status: 400 }
      );
    }

    // Verify lead belongs to authenticated dealership
    const { data: leadRow } = await admin
      .from("leads")
      .select("id, customer_id, vehicle_id")
      .eq("id", payload.leadId)
      .eq("dealership_id", ctx.dealershipId)
      .maybeSingle();

    if (!leadRow) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }

    let buyerName = "Buyer";
    if (leadRow.customer_id) {
      const { data: customer } = await admin
        .from("customers")
        .select("first_name, last_name")
        .eq("id", leadRow.customer_id)
        .eq("dealership_id", ctx.dealershipId)
        .maybeSingle();
      if (customer) {
        const full = `${customer.first_name || ""} ${customer.last_name || ""}`.trim();
        if (full) buyerName = full;
      }
    }

    const details: LiveVoiceCallDetails = {
      channel: "web_voice",
      voiceState: "ringing",
      initiator: "dealer",
      callerName: buyerName,
      dealerName: ctx.userName || ctx.dealershipName || "Dealership Team",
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
      note: buildVoiceCallNote({ initiator: "dealer", state: "ringing" }),
    };

    const { data: inserted, error } = await admin
      .from("lead_activities")
      .insert({
        dealership_id: ctx.dealershipId,
        lead_id: payload.leadId,
        activity_type: "call_logged",
        details,
      })
      .select("id, lead_id, details, created_at")
      .single();

    if (error || !inserted) {
      return NextResponse.json(
        { success: false, error: "Failed to initiate voice call." },
        { status: 500 }
      );
    }

    void broadcastVoiceSignal({
      dealershipId: ctx.dealershipId,
      leadId: payload.leadId,
      callId: String(inserted.id),
      voiceState: "ringing",
      initiator: "dealer",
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

  // Remaining actions operate on an existing callId scoped strictly to ctx.dealershipId
  const { data: existingRow, error: fetchError } = await admin
    .from("lead_activities")
    .select("id, lead_id, details, created_at")
    .eq("id", payload.callId)
    .eq("dealership_id", ctx.dealershipId)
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
        { success: false, error: "This call was already answered or ended." },
        { status: 409 }
      );
    }

    const updatedDetails: LiveVoiceCallDetails = {
      channel: "web_voice",
      voiceState: "connected",
      initiator: existingDetails.initiator === "dealer" ? "dealer" : "buyer",
      callerName: String(existingDetails.callerName || "Buyer"),
      dealerName: ctx.userName || String(existingDetails.dealerName || ctx.dealershipName),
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
      .eq("dealership_id", ctx.dealershipId);

    if (updateErr) {
      return NextResponse.json({ success: false, error: "Failed to answer call." }, { status: 500 });
    }

    void broadcastVoiceSignal({
      dealershipId: ctx.dealershipId,
      leadId: String(existingRow.lead_id),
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
    const isDealerInitiator = existingDetails.initiator === "dealer";
    const field = isDealerInitiator ? "callerCandidates" : "calleeCandidates";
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
      .eq("dealership_id", ctx.dealershipId);

    void broadcastVoiceSignal({
      dealershipId: ctx.dealershipId,
      leadId: String(existingRow.lead_id),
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
    .eq("dealership_id", ctx.dealershipId);

  void broadcastVoiceSignal({
    dealershipId: ctx.dealershipId,
    leadId: String(existingRow.lead_id),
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
