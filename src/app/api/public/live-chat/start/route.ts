import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { resolvePublicDealershipIdByHost } from "@/lib/website/tenant-public";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { checkFormRateLimit } from "@/lib/security/rate-limit";
import { resolveAutoAssigneeForLead } from "@/lib/crm/assignment-actions";
import { notifyOnNewLead } from "@/lib/crm/notifications";
import { signLiveChatToken, type LiveChatBubble } from "@/lib/crm/live-chat";
import { formatChatTimestamp } from "@/lib/crm/omnichannel";
import { deriveBuyerRealtimeTopic } from "@/lib/realtime/topics";
import { broadcastLeadActivity } from "@/lib/realtime/publish";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const StartLiveChatSchema = z
  .object({
    name: z.string().trim().min(2, "Please enter your name.").max(100),
    phone: z.string().trim().max(30).optional().default(""),
    email: z.string().trim().max(150).optional().default(""),
    message: z
      .string()
      .trim()
      .min(1, "Please type a message to start chatting.")
      .max(1500, "Message is too long."),
    vehicleId: z.string().trim().optional(),
    vehicleTitle: z.string().trim().max(180).optional(),
    turnstileToken: z.string().optional().default(""),
    website: z.string().max(0, "Spam detected.").optional().default(""),
  })
  .refine(
    (data) => {
      const hasPhone = data.phone.replace(/\D/g, "").length >= 6;
      const hasEmail = data.email.includes("@") && data.email.includes(".");
      return hasPhone || hasEmail;
    },
    { message: "Please provide your mobile number or email so our team can reach you." }
  );

/**
 * POST /api/public/live-chat/start
 * Starts a Storefront Live Chat session:
 * - Resolves dealership strictly from request host (never trusts client dealershipId)
 * - Enforces Zod, Honeypot, Cloudflare Turnstile, and Upstash rate-limiting
 * - Creates/matches Customer + CRM Lead (`Live Chat`) + auto-assign + live CRM notification
 * - Returns an HMAC-signed session token for ongoing buyer messages
 */
export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = StartLiveChatSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: parsed.error.issues[0]?.message || "Please check your details and try again.",
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const clientIp = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

  // 1. Resolve dealership strictly from verified host
  const dealershipId = await resolvePublicDealershipIdByHost(host);

  // 2. Turnstile verification
  const turnstileResult = await verifyTurnstileToken({
    token: data.turnstileToken,
    remoteIp: clientIp,
  });
  if (!turnstileResult.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Security verification failed. Please complete the security check and try again.",
      },
      { status: 400 }
    );
  }

  // 3. Upstash rate limiting
  const rateLimit = await checkFormRateLimit({
    dealershipId,
    clientIp,
    email: data.email || data.phone || "live-chat",
  });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: "Too many chat requests. Please wait a minute and try again.",
      },
      { status: 429 }
    );
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json(
      { success: false, error: "Live chat service is temporarily unavailable." },
      { status: 503 }
    );
  }

  const normalizedEmail = data.email.trim().toLowerCase();
  const normalizedPhone = data.phone.trim();
  const validVehicleId =
    data.vehicleId && UUID_REGEX.test(data.vehicleId) ? data.vehicleId : null;

  // Verify dealership exists & fetch display name
  const { data: dealerRow } = await admin
    .from("dealerships")
    .select("name")
    .eq("id", dealershipId)
    .maybeSingle();

  const dealershipName = String(dealerRow?.name || "Dealership Team");

  // 4. Find or create customer scoped to this dealership
  let customerId: string | null = null;
  if (normalizedEmail) {
    const { data: existingByEmail } = await admin
      .from("customers")
      .select("id")
      .eq("dealership_id", dealershipId)
      .ilike("email", normalizedEmail)
      .maybeSingle();
    if (existingByEmail?.id) customerId = String(existingByEmail.id);
  }

  if (!customerId && normalizedPhone) {
    const { data: existingByPhone } = await admin
      .from("customers")
      .select("id")
      .eq("dealership_id", dealershipId)
      .eq("phone", normalizedPhone)
      .maybeSingle();
    if (existingByPhone?.id) customerId = String(existingByPhone.id);
  }

  if (!customerId) {
    const { data: newCustomer, error: custErr } = await admin
      .from("customers")
      .insert({
        dealership_id: dealershipId,
        name: data.name,
        email: normalizedEmail || null,
        phone: normalizedPhone || "",
      })
      .select("id")
      .single();

    if (custErr || !newCustomer?.id) {
      return NextResponse.json(
        { success: false, error: "Could not start live chat right now. Please try again." },
        { status: 500 }
      );
    }
    customerId = String(newCustomer.id);
  }

  // 5. Auto-assign & create Lead
  const autoAssign = await resolveAutoAssigneeForLead({
    dealershipId,
    rawSource: "website_enquiry",
    stage: "new",
    vehicleId: validVehicleId || undefined,
  });

  const { data: leadRow, error: leadErr } = await admin
    .from("leads")
    .insert({
      dealership_id: dealershipId,
      customer_id: customerId,
      vehicle_id: validVehicleId,
      assigned_user_id: autoAssign?.assignedUserId || null,
      stage: "new",
    })
    .select("id")
    .single();

  if (leadErr || !leadRow?.id) {
    return NextResponse.json(
      { success: false, error: "Could not create chat session. Please try again." },
      { status: 500 }
    );
  }

  const leadId = String(leadRow.id);
  const nowIso = new Date().toISOString();

  // Record raw inquiry audit trail (matches existing CRM ingestion pattern)
  await admin.from("inquiries").insert({
    dealership_id: dealershipId,
    vehicle_id: validVehicleId,
    source: "live_chat",
    payload: {
      name: data.name,
      email: normalizedEmail,
      phone: normalizedPhone,
      message: data.message,
      vehicleTitle: data.vehicleTitle || null,
    },
    ip_address: clientIp,
  });

  // Record initial live-chat message in lead_activities
  const { data: actRow } = await admin
    .from("lead_activities")
    .insert({
      dealership_id: dealershipId,
      lead_id: leadId,
      activity_type: "note",
      details: {
        channel: "web_chat",
        direction: "inbound",
        senderName: data.name,
        body: data.message,
        vehicleTitle: data.vehicleTitle || undefined,
        note: `Live Chat from ${data.name}${data.vehicleTitle ? ` (${data.vehicleTitle})` : ""}: "${data.message}"`,
      },
    })
    .select("id, created_at")
    .single();

  if (autoAssign) {
    await admin.from("lead_activities").insert({
      dealership_id: dealershipId,
      lead_id: leadId,
      activity_type: "note",
      details: {
        note: `Auto-assigned to ${autoAssign.assigneeName} via rule "${autoAssign.ruleName}"`,
      },
    });
  }

  // Notify dealership team immediately (Bell + Toast + Brevo email)
  void notifyOnNewLead({
    dealershipId,
    leadId,
    vehicleId: validVehicleId || undefined,
    buyerName: data.name,
    buyerPhone: normalizedPhone,
    buyerEmail: normalizedEmail || undefined,
    vehicleTitle: data.vehicleTitle || undefined,
    source: "Live Chat",
    message: data.message,
    assigneeName: autoAssign?.assigneeName,
    assigneeEmail: autoAssign?.assigneeEmail,
    ruleName: autoAssign?.ruleName,
  });

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }

  const token = signLiveChatToken({
    dealershipId,
    leadId,
    buyerName: data.name,
  });

  const createdAt = String(actRow?.created_at || nowIso);
  const initialMessage: LiveChatBubble = {
    id: String(actRow?.id || `chat-${Date.now()}`),
    direction: "inbound",
    senderName: data.name,
    body: data.message,
    createdAt,
    timestampLabel: formatChatTimestamp(createdAt),
  };

  void broadcastLeadActivity({
    dealershipId,
    leadId,
    channel: "web_chat",
  });

  return NextResponse.json({
    success: true,
    token,
    leadId,
    dealershipName,
    buyerName: data.name,
    realtimeTopic: deriveBuyerRealtimeTopic(dealershipId, leadId),
    messages: [initialMessage],
  });
}
