import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import {
  decryptSocialToken,
  encryptSocialToken,
} from "@/lib/social/token-crypto";
import {
  buildWhatsAppPreview,
  formatWhatsAppDisplayPhone,
  mapWhatsAppMediaToAttachments,
  normalizeWhatsAppRecipientPhone,
  sendWhatsAppCloudMediaMessage,
  sendWhatsAppCloudTextMessage,
  verifyWhatsAppPhoneNumber,
  type WhatsAppIncomingMessageEvent,
} from "@/lib/whatsapp/cloud-api";
import { upsertTenantCustomerContact } from "@/lib/crm/contact-upsert";
import { normalizeContactPhone } from "@/lib/crm/contacts";
import { resolveAutoAssigneeForLead } from "@/lib/crm/assignment-actions";
import { notifyOnNewLead } from "@/lib/crm/notifications";
import { logOutboundMessage } from "@/lib/crm/message-log";
import { broadcastLeadActivity } from "@/lib/realtime/publish";
import type { ChatAttachment } from "@/lib/crm/attachments";

export interface WhatsAppConnectionSummary {
  id: string;
  dealershipId: string;
  status: "connected" | "disconnected" | "error";
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  messagingEnabled: boolean;
  lastInboundAt: string | null;
  lastOutboundAt: string | null;
  connectedAt: string;
  updatedAt: string;
}

export interface WhatsAppConversationSummary {
  id: string;
  participantId: string;
  participantName: string | null;
  participantPhone: string | null;
  leadId: string;
  lastMessagePreview: string | null;
  lastInboundAt: string | null;
  lastMessageAt: string;
  status: "open" | "archived";
}

function mapConnectionRow(row: Record<string, unknown>): WhatsAppConnectionSummary {
  return {
    id: String(row.id),
    dealershipId: String(row.dealership_id),
    status:
      row.status === "error" || row.status === "disconnected"
        ? row.status
        : "connected",
    wabaId: String(row.waba_id || ""),
    phoneNumberId: String(row.phone_number_id || ""),
    displayPhoneNumber:
      typeof row.display_phone_number === "string" ? row.display_phone_number : null,
    verifiedName: typeof row.verified_name === "string" ? row.verified_name : null,
    qualityRating: typeof row.quality_rating === "string" ? row.quality_rating : null,
    messagingEnabled: Boolean(row.messaging_enabled),
    lastInboundAt: typeof row.last_inbound_at === "string" ? row.last_inbound_at : null,
    lastOutboundAt: typeof row.last_outbound_at === "string" ? row.last_outbound_at : null,
    connectedAt: String(row.connected_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

/**
 * Fetches safe display metadata (ZERO access tokens) for a dealership's WhatsApp Cloud API connection.
 */
export async function getWhatsAppConnectionSummary(
  dealershipId: string
): Promise<WhatsAppConnectionSummary | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;

  try {
    const { data } = await admin
      .from("whatsapp_connections")
      .select(
        "id, dealership_id, status, waba_id, phone_number_id, display_phone_number, verified_name, quality_rating, messaging_enabled, last_inbound_at, last_outbound_at, connected_at, updated_at"
      )
      .eq("dealership_id", dealershipId)
      .maybeSingle();

    if (!data) return null;
    return mapConnectionRow(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

/**
 * Fast boolean check used by CRM chat views to decide between Official Cloud API vs `wa.me` link.
 */
export async function isWhatsAppCloudActiveForDealership(
  dealershipId: string
): Promise<boolean> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return false;

  try {
    const access = await getMetaSocialSuiteAccess(dealershipId);
    if (!access.enabled) return false;

    const { data } = await admin
      .from("whatsapp_connections")
      .select("id, status, messaging_enabled")
      .eq("dealership_id", dealershipId)
      .eq("status", "connected")
      .eq("messaging_enabled", true)
      .maybeSingle();

    return Boolean(data?.id);
  } catch {
    return false;
  }
}

/**
 * Fetches recent WhatsApp Business conversations for `/admin/marketing/social`.
 */
export async function getRecentWhatsAppConversations(
  dealershipId: string,
  limit = 15
): Promise<WhatsAppConversationSummary[]> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return [];

  try {
    const { data, error } = await admin
      .from("social_conversations")
      .select(
        "id, participant_id, participant_name, participant_phone, lead_id, last_message_preview, last_inbound_at, last_message_at, status"
      )
      .eq("dealership_id", dealershipId)
      .eq("platform", "whatsapp")
      .order("last_message_at", { ascending: false })
      .limit(limit);

    if (error || !data) return [];

    return data.map((row) => ({
      id: String(row.id),
      participantId: String(row.participant_id),
      participantName:
        typeof row.participant_name === "string" ? row.participant_name : null,
      participantPhone:
        typeof row.participant_phone === "string" ? row.participant_phone : null,
      leadId: String(row.lead_id),
      lastMessagePreview:
        typeof row.last_message_preview === "string" ? row.last_message_preview : null,
      lastInboundAt:
        typeof row.last_inbound_at === "string" ? row.last_inbound_at : null,
      lastMessageAt: String(row.last_message_at),
      status: row.status === "archived" ? "archived" : "open",
    }));
  } catch {
    return [];
  }
}

/**
 * Validates credentials against Meta Graph API, encrypts token via AES-256-GCM,
 * and saves the dealership's WhatsApp Business Cloud API connection.
 */
export async function saveWhatsAppConnection(params: {
  dealershipId: string;
  userId?: string | null;
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
}): Promise<{
  success: boolean;
  connection?: WhatsAppConnectionSummary;
  error?: string;
}> {
  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, error: "Database service unavailable." };
  }

  let profile;
  try {
    profile = await verifyWhatsAppPhoneNumber({
      phoneNumberId: params.phoneNumberId,
      accessToken: params.accessToken,
    });
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Could not verify WhatsApp Phone Number ID or Access Token with Meta.",
    };
  }

  const encryptedToken = encryptSocialToken(params.accessToken.trim());
  const nowIso = new Date().toISOString();

  const { data: saved, error } = await admin
    .from("whatsapp_connections")
    .upsert(
      {
        dealership_id: params.dealershipId,
        status: "connected",
        waba_id: params.wabaId.trim(),
        phone_number_id: profile.phoneNumberId,
        display_phone_number: profile.displayPhoneNumber,
        verified_name: profile.verifiedName,
        quality_rating: profile.qualityRating,
        access_token_encrypted: encryptedToken,
        messaging_enabled: true,
        connected_by:
          params.userId && /^[0-9a-f-]{36}$/i.test(params.userId)
            ? params.userId
            : null,
        connected_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: "dealership_id" }
    )
    .select(
      "id, dealership_id, status, waba_id, phone_number_id, display_phone_number, verified_name, quality_rating, messaging_enabled, last_inbound_at, last_outbound_at, connected_at, updated_at"
    )
    .single();

  if (error || !saved) {
    if (error?.message?.includes("whatsapp_connections_active_phone_number_idx")) {
      return {
        success: false,
        error:
          "This WhatsApp Phone Number ID is already connected to another dealership.",
      };
    }
    return {
      success: false,
      error: error?.message || "Failed to save WhatsApp Business connection.",
    };
  }

  try {
    await admin.from("audit_logs").insert({
      dealership_id: params.dealershipId,
      actor_id:
        params.userId && /^[0-9a-f-]{36}$/i.test(params.userId)
          ? params.userId
          : null,
      action: "whatsapp_cloud_connected",
      resource_type: "whatsapp_connections",
      resource_id: String(saved.id),
      metadata: {
        phone_number_id: profile.phoneNumberId,
        display_phone_number: profile.displayPhoneNumber,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  return {
    success: true,
    connection: mapConnectionRow(saved as Record<string, unknown>),
  };
}

/**
 * Fetches the decrypted WhatsApp token server-side ONLY (used by media proxy & outbound sends).
 */
export async function getWhatsAppDecryptedCredentials(
  dealershipId: string
): Promise<{
  phoneNumberId: string;
  accessToken: string;
  messagingEnabled: boolean;
} | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;

  const { data } = await admin
    .from("whatsapp_connections")
    .select("phone_number_id, access_token_encrypted, messaging_enabled, status")
    .eq("dealership_id", dealershipId)
    .eq("status", "connected")
    .maybeSingle();

  if (!data?.phone_number_id || !data?.access_token_encrypted) return null;
  const accessToken = decryptSocialToken(String(data.access_token_encrypted));
  if (!accessToken) return null;

  return {
    phoneNumberId: String(data.phone_number_id),
    accessToken,
    messagingEnabled: Boolean(data.messaging_enabled),
  };
}

/**
 * Idempotently ingests an inbound WhatsApp Business message into the dealership's CRM.
 * - Matches existing WhatsApp conversation first
 * - Otherwise matches an existing customer/lead in the same dealership by phone number
 * - Otherwise creates a deduplicated contact + new lead + auto-assignment + notification
 */
export async function ingestWhatsAppInboundMessage(params: {
  dealershipId: string;
  phoneNumberId: string;
  event: WhatsAppIncomingMessageEvent;
}): Promise<{
  status: "ingested" | "duplicate" | "failed";
  leadId?: string | null;
  error?: string;
}> {
  const admin = createServiceRoleClient();
  if (!admin) {
    return { status: "failed", error: "Database service unavailable." };
  }

  const { event } = params;
  const nowIso = new Date(event.timestampMs || Date.now()).toISOString();
  const displayPhone = formatWhatsAppDisplayPhone(event.fromPhone);
  const attachments = mapWhatsAppMediaToAttachments(event.media);
  const preview = buildWhatsAppPreview(event.text, attachments);
  const normalizedInboundPhone = normalizeContactPhone(event.fromPhone);

  try {
    // 1. Check for existing WhatsApp thread scoped strictly to dealership
    const { data: existingConv } = await admin
      .from("social_conversations")
      .select("id, lead_id, customer_id, participant_name")
      .eq("dealership_id", params.dealershipId)
      .eq("platform", "whatsapp")
      .eq("participant_id", event.fromPhone)
      .maybeSingle();

    let leadId = existingConv?.lead_id ? String(existingConv.lead_id) : null;
    let senderName =
      typeof existingConv?.participant_name === "string" &&
      existingConv.participant_name.trim()
        ? existingConv.participant_name.trim()
        : event.profileName || null;

    // 2. Deduplicate webhook retries by Meta message ID (`wamid.*`)
    if (leadId) {
      const { data: recentActs } = await admin
        .from("lead_activities")
        .select("id, details")
        .eq("dealership_id", params.dealershipId)
        .eq("lead_id", leadId)
        .order("created_at", { ascending: false })
        .limit(30);

      const alreadyRecorded = (recentActs || []).some((row) => {
        const d = row.details as Record<string, unknown> | null;
        return d?.waMessageId && String(d.waMessageId) === event.messageId;
      });
      if (alreadyRecorded) {
        return { status: "duplicate", leadId };
      }
    }

    // 3. New conversation -> try matching existing customer & active lead by phone first
    if (!leadId) {
      let matchedCustomerId: string | null = null;
      if (normalizedInboundPhone) {
        const last6 = normalizedInboundPhone.slice(-6);
        const { data: candidates } = await admin
          .from("customers")
          .select("id, name, phone")
          .eq("dealership_id", params.dealershipId)
          .ilike("phone", `%${last6}%`)
          .limit(25);

        const matchedCust = (candidates || []).find(
          (row) => normalizeContactPhone(row.phone) === normalizedInboundPhone
        );
        if (matchedCust?.id) {
          matchedCustomerId = String(matchedCust.id);
          if (!senderName && typeof matchedCust.name === "string" && matchedCust.name.trim()) {
            senderName = matchedCust.name.trim();
          }

          const { data: latestLead } = await admin
            .from("leads")
            .select("id")
            .eq("dealership_id", params.dealershipId)
            .eq("customer_id", matchedCustomerId)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (latestLead?.id) {
            leadId = String(latestLead.id);
          }
        }
      }

      const finalBuyerName =
        senderName || `WhatsApp Buyer (${event.fromPhone.slice(-4)})`;
      senderName = finalBuyerName;

      if (!matchedCustomerId) {
        const { customerId, error: custErr } = await upsertTenantCustomerContact(admin, {
          dealershipId: params.dealershipId,
          name: finalBuyerName,
          email: "",
          phone: displayPhone,
        });
        if (!customerId) {
          throw new Error(custErr || "Could not create CRM contact for WhatsApp message.");
        }
        matchedCustomerId = customerId;
      }

      let isBrandNewLead = false;
      let autoAssign: Awaited<ReturnType<typeof resolveAutoAssigneeForLead>> = null;

      if (!leadId) {
        isBrandNewLead = true;
        autoAssign = await resolveAutoAssigneeForLead({
          dealershipId: params.dealershipId,
          rawSource: "website_enquiry",
          stage: "new",
        });

        const { data: newLead, error: leadErr } = await admin
          .from("leads")
          .insert({
            dealership_id: params.dealershipId,
            customer_id: matchedCustomerId,
            assigned_user_id: autoAssign?.assignedUserId || null,
            stage: "new",
          })
          .select("id")
          .single();

        if (leadErr || !newLead?.id) {
          throw new Error(leadErr?.message || "Failed to create CRM lead for WhatsApp.");
        }
        leadId = String(newLead.id);
      }

      await admin.from("social_conversations").upsert(
        {
          dealership_id: params.dealershipId,
          platform: "whatsapp",
          participant_id: event.fromPhone,
          participant_name: finalBuyerName,
          participant_phone: displayPhone,
          phone_number_id: params.phoneNumberId,
          lead_id: leadId,
          customer_id: matchedCustomerId,
          last_message_preview: preview,
          last_inbound_at: nowIso,
          last_message_at: nowIso,
          status: "open",
          updated_at: nowIso,
        },
        { onConflict: "dealership_id,platform,participant_id" }
      );

      if (isBrandNewLead) {
        void notifyOnNewLead({
          dealershipId: params.dealershipId,
          leadId,
          buyerName: finalBuyerName,
          buyerPhone: displayPhone,
          buyerEmail: "",
          source: "WhatsApp",
          message: preview,
          assigneeName: autoAssign?.assigneeName,
          assigneeEmail: autoAssign?.assigneeEmail,
          ruleName: autoAssign?.ruleName,
        });
      }
    } else {
      await admin
        .from("social_conversations")
        .update({
          ...(event.profileName && !existingConv?.participant_name
            ? { participant_name: event.profileName }
            : {}),
          last_message_preview: preview,
          last_inbound_at: nowIso,
          last_message_at: nowIso,
          status: "open",
          updated_at: nowIso,
        })
        .eq("id", existingConv!.id)
        .eq("dealership_id", params.dealershipId);
    }

    const displayName = senderName || `WhatsApp Buyer (${event.fromPhone.slice(-4)})`;

    await admin.from("lead_activities").insert({
      dealership_id: params.dealershipId,
      lead_id: leadId,
      activity_type: "note",
      details: {
        channel: "whatsapp",
        direction: "inbound",
        mode: "cloud_api",
        senderName: displayName,
        phone: displayPhone,
        waMessageId: event.messageId,
        body: event.text,
        ...(attachments.length > 0 ? { attachments } : {}),
        note: `WhatsApp from ${displayName}: ${preview}`,
      },
    });

    await Promise.all([
      admin
        .from("leads")
        .update({ updated_at: nowIso })
        .eq("id", leadId)
        .eq("dealership_id", params.dealershipId),
      admin
        .from("whatsapp_connections")
        .update({
          last_inbound_at: nowIso,
          updated_at: nowIso,
        })
        .eq("dealership_id", params.dealershipId),
    ]);

    void broadcastLeadActivity({
      dealershipId: params.dealershipId,
      leadId,
      channel: "whatsapp",
    });

    return { status: "ingested", leadId };
  } catch (err) {
    console.error("[WhatsApp Cloud Ingest] Failed:", err);
    return {
      status: "failed",
      error: err instanceof Error ? err.message : "Failed to ingest WhatsApp message.",
    };
  }
}

/**
 * Sends a live outbound WhatsApp reply via the dealership's connected Official
 * WhatsApp Business Cloud API. Returns `mode: "fallback_wa_me"` if the dealership
 * has not connected Cloud API yet so existing `wa.me` click-to-chat continues working.
 */
export async function sendWhatsAppCloudReply(params: {
  dealershipId: string;
  leadId: string;
  toPhone: string;
  toName: string;
  body: string;
  attachments?: ChatAttachment[];
  senderName: string;
  vehicleTitle?: string;
  actorUserId?: string | null;
}): Promise<
  | { mode: "fallback_wa_me" }
  | {
      mode: "cloud_api";
      success: boolean;
      error?: string;
      persistedId?: string;
      createdAt?: string;
      waMessageId?: string;
    }
> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { mode: "fallback_wa_me" };
  }

  const access = await getMetaSocialSuiteAccess(params.dealershipId);
  if (!access.enabled) {
    return { mode: "fallback_wa_me" };
  }

  const creds = await getWhatsAppDecryptedCredentials(params.dealershipId);
  if (!creds || !creds.messagingEnabled) {
    return { mode: "fallback_wa_me" };
  }

  const recipient = normalizeWhatsAppRecipientPhone(params.toPhone);
  if (!recipient) {
    return {
      mode: "cloud_api",
      success: false,
      error: "Please provide a valid phone number for WhatsApp.",
    };
  }

  const cleanText = params.body.trim();
  const attachments = params.attachments || [];
  let lastWaMessageId = `wamid_${Date.now()}`;

  try {
    if (attachments.length > 0) {
      // Send first attachment with message text as caption if provided
      for (let i = 0; i < attachments.length; i++) {
        const att = attachments[i];
        const sentAtt = await sendWhatsAppCloudMediaMessage({
          phoneNumberId: creds.phoneNumberId,
          accessToken: creds.accessToken,
          toPhone: recipient,
          attachment: att,
          caption: i === 0 && cleanText ? cleanText : undefined,
        });
        lastWaMessageId = sentAtt.messageId;
      }
    } else if (cleanText) {
      const sentText = await sendWhatsAppCloudTextMessage({
        phoneNumberId: creds.phoneNumberId,
        accessToken: creds.accessToken,
        toPhone: recipient,
        body: cleanText,
      });
      lastWaMessageId = sentText.messageId;
    }
  } catch (err) {
    return {
      mode: "cloud_api",
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to deliver WhatsApp message via Cloud API.",
    };
  }

  const nowIso = new Date().toISOString();
  const preview = buildWhatsAppPreview(cleanText, attachments);
  const displayPhone = formatWhatsAppDisplayPhone(recipient);

  const details: Record<string, unknown> = {
    channel: "whatsapp",
    direction: "outbound",
    mode: "cloud_api",
    senderName: params.senderName,
    phone: params.toPhone,
    waMessageId: lastWaMessageId,
    body: cleanText,
    ...(attachments.length > 0 ? { attachments } : {}),
    note: `WhatsApp sent (${params.senderName}): ${preview}`,
  };

  let persistedId = lastWaMessageId;
  let persistedAt = nowIso;

  const { data: inserted } = await admin
    .from("lead_activities")
    .insert({
      dealership_id: params.dealershipId,
      lead_id: params.leadId,
      user_id:
        params.actorUserId && /^[0-9a-f-]{36}$/i.test(params.actorUserId)
          ? params.actorUserId
          : null,
      activity_type: "note",
      details,
    })
    .select("id, created_at")
    .single();

  if (inserted?.id) {
    persistedId = String(inserted.id);
    persistedAt = String(inserted.created_at || nowIso);
  }

  await Promise.all([
    admin.from("social_conversations").upsert(
      {
        dealership_id: params.dealershipId,
        platform: "whatsapp",
        participant_id: recipient,
        participant_name: params.toName,
        participant_phone: displayPhone,
        phone_number_id: creds.phoneNumberId,
        lead_id: params.leadId,
        last_message_preview: preview,
        last_message_at: nowIso,
        status: "open",
        updated_at: nowIso,
      },
      { onConflict: "dealership_id,platform,participant_id" }
    ),
    admin
      .from("leads")
      .update({ updated_at: nowIso })
      .eq("id", params.leadId)
      .eq("dealership_id", params.dealershipId),
    admin
      .from("whatsapp_connections")
      .update({ last_outbound_at: nowIso, updated_at: nowIso })
      .eq("dealership_id", params.dealershipId),
  ]);

  logOutboundMessage({
    dealershipId: params.dealershipId,
    channel: "whatsapp",
    recipientName: params.toName,
    recipientAddress: displayPhone,
    subjectOrVehicle: params.vehicleTitle || "WhatsApp Business Chat",
    body: cleanText || preview,
    status: "sent",
  });

  void broadcastLeadActivity({
    dealershipId: params.dealershipId,
    leadId: params.leadId,
    channel: "whatsapp",
  });

  return {
    mode: "cloud_api",
    success: true,
    persistedId,
    createdAt: persistedAt,
    waMessageId: lastWaMessageId,
  };
}
