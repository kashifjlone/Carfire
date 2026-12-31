import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { resolvePublicDealershipIdByHost } from "@/lib/website/tenant-public";
import {
  mapActivitiesToPublicLiveChat,
  verifyLiveChatToken,
  type LiveChatBubble,
} from "@/lib/crm/live-chat";
import { formatChatTimestamp } from "@/lib/crm/omnichannel";
import { ChatAttachmentsArraySchema } from "@/lib/crm/attachments";
import { deriveBuyerRealtimeTopic } from "@/lib/realtime/topics";
import { broadcastLeadActivity } from "@/lib/realtime/publish";

const SendBuyerMessageSchema = z
  .object({
    message: z
      .string()
      .trim()
      .max(1500, "Message is too long.")
      .default(""),
    attachments: ChatAttachmentsArraySchema.optional(),
  })
  .refine((d) => d.message.length >= 1 || (d.attachments && d.attachments.length > 0), {
    message: "Please enter a message or attach a file.",
  });

function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}

/**
 * GET /api/public/live-chat/messages
 * Returns buyer-safe `web_chat` messages for the authenticated signed session token.
 */
export async function GET(request: Request) {
  const token = verifyLiveChatToken(extractBearerToken(request));
  if (!token) {
    return NextResponse.json(
      { success: false, error: "Chat session expired. Please start a new chat." },
      { status: 401 }
    );
  }

  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const hostDealershipId = await resolvePublicDealershipIdByHost(host);

  // Defense-in-depth: ensure token belongs to the active storefront tenant
  if (token.dealershipId !== hostDealershipId) {
    return NextResponse.json(
      { success: false, error: "Chat session does not match this dealership." },
      { status: 403 }
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json({ success: true, messages: [] });
  }

  const [{ data: dealer }, { data: rows, error }] = await Promise.all([
    admin.from("dealerships").select("name").eq("id", token.dealershipId).maybeSingle(),
    admin
      .from("lead_activities")
      .select("id, details, created_at")
      .eq("dealership_id", token.dealershipId)
      .eq("lead_id", token.leadId)
      .order("created_at", { ascending: true })
      .limit(100),
  ]);

  if (error) {
    return NextResponse.json(
      { success: false, error: "Could not load chat messages." },
      { status: 500 }
    );
  }

  const messages = mapActivitiesToPublicLiveChat(
    (rows || []) as Array<{
      id: string;
      details: Record<string, unknown> | null;
      created_at: string;
    }>,
    String(dealer?.name || "Dealership Team")
  );

  return NextResponse.json({
    success: true,
    realtimeTopic: deriveBuyerRealtimeTopic(token.dealershipId, token.leadId),
    messages,
  });
}

/**
 * POST /api/public/live-chat/messages
 * Sends a follow-up buyer message in an active Storefront Live Chat session.
 */
export async function POST(request: Request) {
  const token = verifyLiveChatToken(extractBearerToken(request));
  if (!token) {
    return NextResponse.json(
      { success: false, error: "Chat session expired. Please start a new chat." },
      { status: 401 }
    );
  }

  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const hostDealershipId = await resolvePublicDealershipIdByHost(host);

  if (token.dealershipId !== hostDealershipId) {
    return NextResponse.json(
      { success: false, error: "Chat session does not match this dealership." },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = SendBuyerMessageSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Invalid message." },
      { status: 400 }
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json(
      { success: false, error: "Live chat service unavailable." },
      { status: 503 }
    );
  }

  const nowIso = new Date().toISOString();
  const body = parsed.data.message;
  const attachments = parsed.data.attachments || [];

  const { data: inserted, error } = await admin
    .from("lead_activities")
    .insert({
      dealership_id: token.dealershipId,
      lead_id: token.leadId,
      activity_type: "note",
      details: {
        channel: "web_chat",
        direction: "inbound",
        senderName: token.buyerName,
        body,
        ...(attachments.length > 0 ? { attachments } : {}),
        note: `Live Chat from ${token.buyerName}: ${body || `${attachments.length} attachment(s)`}`,
      },
    })
    .select("id, created_at")
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { success: false, error: "Failed to send message." },
      { status: 500 }
    );
  }

  // Bump lead updated_at so CRM team sees fresh activity immediately
  await admin
    .from("leads")
    .update({ updated_at: nowIso })
    .eq("id", token.leadId)
    .eq("dealership_id", token.dealershipId);

  const createdAt = String(inserted.created_at || nowIso);
  const message: LiveChatBubble = {
    id: String(inserted.id),
    direction: "inbound",
    senderName: token.buyerName,
    body,
    ...(attachments.length > 0 ? { attachments } : {}),
    createdAt,
    timestampLabel: formatChatTimestamp(createdAt),
  };

  void broadcastLeadActivity({
    dealershipId: token.dealershipId,
    leadId: token.leadId,
    channel: "web_chat",
  });

  return NextResponse.json({
    success: true,
    message,
  });
}
