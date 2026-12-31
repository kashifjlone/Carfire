import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getMetaAppCredentials } from "@/lib/social/meta-graph";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import { decryptSocialToken } from "@/lib/social/token-crypto";
import {
  extractLeadgenNotifications,
  verifyMetaWebhookSignature,
  verifyMetaWebhookToken,
} from "@/lib/social/lead-ads";
import { extractMetaMessagingEvents } from "@/lib/social/messaging";
import {
  ingestMetaDirectMessage,
  ingestMetaLeadAdSubmission,
} from "@/lib/social/service";
import { extractWhatsAppWebhookEvents } from "@/lib/whatsapp/cloud-api";
import { ingestWhatsAppInboundMessage } from "@/lib/whatsapp/service";

function getExpectedVerifyToken(): string {
  return (
    process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() ||
    (process.env.NODE_ENV !== "production"
      ? "carfire_meta_webhook_dev_verify"
      : "")
  );
}

/**
 * GET /api/webhooks/meta
 * Handles Meta's webhook URL verification challenge (`hub.mode=subscribe&hub.verify_token=...&hub.challenge=...`).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  if (mode === "subscribe" && challenge) {
    const expected = getExpectedVerifyToken();
    if (verifyMetaWebhookToken(token, expected)) {
      return new Response(challenge, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }
    return NextResponse.json(
      { ok: false, error: "Invalid Meta webhook verify token." },
      { status: 403 }
    );
  }

  // Diagnostic health check when visited without hub.mode
  const creds = getMetaAppCredentials();
  const whatsappAppSecret = process.env.META_WHATSAPP_APP_SECRET?.trim() || "";
  return NextResponse.json({
    ok: true,
    endpoint: "/api/webhooks/meta",
    supportedObjects: [
      "page:leadgen",
      "page:messages",
      "instagram:messages",
      "whatsapp_business_account:messages",
    ],
    appSecretConfigured: Boolean(creds.appSecret),
    whatsappAppSecretConfigured: Boolean(whatsappAppSecret),
    verifyTokenConfigured: Boolean(process.env.META_WEBHOOK_VERIFY_TOKEN?.trim()),
  });
}

/**
 * POST /api/webhooks/meta
 * Central Multi-Tenant Meta Webhook Receiver:
 * - Phase 2: Facebook & Instagram Lead Ads (`page:leadgen`)
 * - Phase 3: Facebook Messenger (`page:messages`) & Instagram DMs (`instagram:messages`)
 * - WhatsApp Business Cloud API (`whatsapp_business_account:messages`)
 *
 * Security invariants (AGENTS.md Rule 2):
 * - Verifies Meta's `X-Hub-Signature-256` HMAC-SHA256 signature against `META_APP_SECRET`
 *   (or `META_WHATSAPP_APP_SECRET` when a dedicated WhatsApp Meta App is used).
 * - Resolves `dealership_id` strictly from `social_connections` / `whatsapp_connections`.
 * - Never trusts client-supplied dealership IDs or unverified payloads.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const { appSecret } = getMetaAppCredentials();
  const whatsappAppSecret = process.env.META_WHATSAPP_APP_SECRET?.trim() || "";

  if (!appSecret && !whatsappAppSecret) {
    return NextResponse.json(
      { ok: false, error: "META_APP_SECRET is not configured." },
      { status: 503 }
    );
  }

  const signature = request.headers.get("x-hub-signature-256");
  const validMetaSig = Boolean(
    appSecret &&
      verifyMetaWebhookSignature({
        rawBody,
        signatureHeader: signature,
        appSecret,
      })
  );
  const validWhatsAppSig = Boolean(
    whatsappAppSecret &&
      verifyMetaWebhookSignature({
        rawBody,
        signatureHeader: signature,
        appSecret: whatsappAppSecret,
      })
  );

  if (!validMetaSig && !validWhatsAppSig) {
    return NextResponse.json(
      { ok: false, error: "Invalid X-Hub-Signature-256 signature." },
      { status: 401 }
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  // Enforce strict per-app signature scoping: page/instagram events must match META_APP_SECRET
  const rootObject =
    payload && typeof payload === "object"
      ? (payload as { object?: unknown }).object
      : undefined;
  if (rootObject !== "whatsapp_business_account" && !validMetaSig) {
    return NextResponse.json(
      { ok: false, error: "Invalid X-Hub-Signature-256 signature for Meta object." },
      { status: 401 }
    );
  }

  const leadNotifications = extractLeadgenNotifications(payload);
  const dmEvents = extractMetaMessagingEvents(payload);
  const waEvents = extractWhatsAppWebhookEvents(payload);

  if (
    leadNotifications.length === 0 &&
    dmEvents.length === 0 &&
    waEvents.messages.length === 0
  ) {
    // Acknowledge unsupported or echo Meta webhook events cleanly with 200 OK
    return NextResponse.json({
      ok: true,
      processed: 0,
      messagesProcessed: 0,
      whatsappProcessed: 0,
      duplicates: 0,
      skipped: 0,
    });
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Database service unavailable." },
      { status: 503 }
    );
  }

  let processed = 0;
  let messagesProcessed = 0;
  let whatsappProcessed = 0;
  let duplicates = 0;
  let skipped = 0;

  // 1. Phase 2: Lead Ads ingestion (`page:leadgen`)
  for (const notif of leadNotifications) {
    try {
      const { data: conn } = await admin
        .from("social_connections")
        .select("dealership_id, facebook_page_id, access_token_encrypted")
        .eq("provider", "meta")
        .eq("status", "connected")
        .eq("facebook_page_id", notif.pageId)
        .maybeSingle();

      if (!conn?.dealership_id || !conn.access_token_encrypted) {
        skipped += 1;
        continue;
      }

      const access = await getMetaSocialSuiteAccess(String(conn.dealership_id));
      if (!access.enabled) {
        skipped += 1;
        continue;
      }

      const pageAccessToken = decryptSocialToken(String(conn.access_token_encrypted));
      if (!pageAccessToken) {
        skipped += 1;
        continue;
      }

      const result = await ingestMetaLeadAdSubmission({
        dealershipId: String(conn.dealership_id),
        facebookPageId: notif.pageId,
        pageAccessToken,
        leadgenId: notif.leadgenId,
        formId: notif.formId,
        adId: notif.adId,
      });

      if (result.status === "ingested") processed += 1;
      else if (result.status === "duplicate") duplicates += 1;
      else skipped += 1;
    } catch (err) {
      console.error("[Meta Webhook] Leadgen ingestion error:", err);
      skipped += 1;
    }
  }

  // 2. Phase 3: Facebook Messenger & Instagram DM ingestion
  for (const dmEvent of dmEvents) {
    try {
      const lookupColumn =
        dmEvent.platform === "instagram" ? "instagram_account_id" : "facebook_page_id";

      const { data: conn } = await admin
        .from("social_connections")
        .select("dealership_id, facebook_page_id, instagram_account_id, access_token_encrypted")
        .eq("provider", "meta")
        .eq("status", "connected")
        .eq(lookupColumn, dmEvent.businessAccountId)
        .maybeSingle();

      if (!conn?.dealership_id || !conn.access_token_encrypted) {
        skipped += 1;
        continue;
      }

      const access = await getMetaSocialSuiteAccess(String(conn.dealership_id));
      if (!access.enabled) {
        skipped += 1;
        continue;
      }

      const pageAccessToken = decryptSocialToken(String(conn.access_token_encrypted));
      if (!pageAccessToken) {
        skipped += 1;
        continue;
      }

      const result = await ingestMetaDirectMessage({
        dealershipId: String(conn.dealership_id),
        facebookPageId: String(conn.facebook_page_id),
        instagramAccountId:
          typeof conn.instagram_account_id === "string"
            ? conn.instagram_account_id
            : null,
        pageAccessToken,
        event: dmEvent,
      });

      if (result.status === "ingested") messagesProcessed += 1;
      else if (result.status === "duplicate") duplicates += 1;
      else skipped += 1;
    } catch (err) {
      console.error("[Meta Webhook] Messaging ingestion error:", err);
      skipped += 1;
    }
  }

  // 3. Official WhatsApp Business Cloud API inbound messages
  for (const waMsg of waEvents.messages) {
    try {
      const { data: waConn } = await admin
        .from("whatsapp_connections")
        .select("dealership_id, phone_number_id, messaging_enabled")
        .eq("status", "connected")
        .eq("phone_number_id", waMsg.phoneNumberId)
        .maybeSingle();

      if (!waConn?.dealership_id || !waConn.messaging_enabled) {
        skipped += 1;
        continue;
      }

      const access = await getMetaSocialSuiteAccess(String(waConn.dealership_id));
      if (!access.enabled) {
        skipped += 1;
        continue;
      }

      const result = await ingestWhatsAppInboundMessage({
        dealershipId: String(waConn.dealership_id),
        phoneNumberId: waMsg.phoneNumberId,
        event: waMsg,
      });

      if (result.status === "ingested") whatsappProcessed += 1;
      else if (result.status === "duplicate") duplicates += 1;
      else skipped += 1;
    } catch (err) {
      console.error("[Meta Webhook] WhatsApp ingestion error:", err);
      skipped += 1;
    }
  }

  if (processed > 0 || messagesProcessed > 0 || whatsappProcessed > 0) {
    try {
      revalidatePath("/admin/leads");
      revalidatePath("/admin/marketing/social");
    } catch {
      // Non-blocking
    }
  }

  return NextResponse.json({
    ok: true,
    processed,
    messagesProcessed,
    whatsappProcessed,
    duplicates,
    skipped,
  });
}
