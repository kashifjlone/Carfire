import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { parseInboundEmailWebhookPayload } from "@/lib/crm/inbound-email";
import { resolveAutoAssigneeForLead } from "@/lib/crm/assignment-actions";
import { notifyOnNewLead } from "@/lib/crm/notifications";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function verifyWebhookSecret(request: Request): boolean {
  const expected = process.env.CRM_INBOUND_EMAIL_SECRET?.trim();
  // If secret is configured, fail closed unless provided and equal
  if (!expected) {
    // Require secret in production unless explicitly running in local dev/test
    return process.env.NODE_ENV !== "production";
  }

  const url = new URL(request.url);
  const authHeader = request.headers.get("authorization") || "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const candidate =
    request.headers.get("x-webhook-secret")?.trim() ||
    bearer ||
    url.searchParams.get("secret")?.trim() ||
    "";

  if (!candidate) return false;

  const expectedBuf = Buffer.from(expected);
  const candidateBuf = Buffer.from(candidate);
  if (expectedBuf.length !== candidateBuf.length) return false;

  return timingSafeEqual(expectedBuf, candidateBuf);
}

/**
 * Health check endpoint so Brevo / Cloudflare / Mailgun can verify webhook reachability.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    endpoint: "/api/webhooks/inbound-email",
    inboundDomainConfigured: Boolean(process.env.CRM_INBOUND_EMAIL_DOMAIN?.trim()),
    secretConfigured: Boolean(process.env.CRM_INBOUND_EMAIL_SECRET?.trim()),
  });
}

/**
 * Inbound Email Webhook (Brevo Inbound Parsing, Resend, Postmark, Mailgun, Cloudflare Email Workers)
 *
 * Routes incoming client email replies directly into the matched CRM lead's unified chat timeline
 * (`lead_activities` with `details.channel = "email"` and `details.direction = "inbound"`).
 *
 * Tenant isolation: `dealership_id` is ALWAYS derived from the matched `leads` / `customers`
 * database row (never trusted from external request fields).
 */
export async function POST(request: Request) {
  if (!verifyWebhookSecret(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized webhook request." },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const obj: Record<string, string> = {};
      formData.forEach((value, key) => {
        if (typeof value === "string") obj[key] = value;
      });
      rawBody = obj;
    } else {
      rawBody = await request.json();
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON or form payload." },
      { status: 400 }
    );
  }

  const emails = parseInboundEmailWebhookPayload(rawBody);
  if (emails.length === 0) {
    return NextResponse.json({ ok: true, processed: 0, skipped: 1 });
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Database service unavailable." },
      { status: 503 }
    );
  }

  let processed = 0;
  let createdLeads = 0;
  let skipped = 0;

  for (const email of emails) {
    try {
      let targetDealershipId: string | null = null;
      let targetLeadId: string | null = null;
      let matchedBy: "reply_to_tag" | "sender_email" | "new_lead" = "reply_to_tag";

      // 1. Exact match via Reply-To plus-address tag (`reply+<lead-uuid>@...`)
      if (email.matchedLeadId && UUID_REGEX.test(email.matchedLeadId)) {
        const { data: leadRow } = await admin
          .from("leads")
          .select("id, dealership_id")
          .eq("id", email.matchedLeadId)
          .maybeSingle();

        if (leadRow?.id && leadRow?.dealership_id) {
          targetLeadId = String(leadRow.id);
          targetDealershipId = String(leadRow.dealership_id);
          matchedBy = "reply_to_tag";
        }
      }

      // 2. Fallback: Match existing customer by sender email -> latest lead for that customer
      if (!targetLeadId) {
        const { data: customerRows } = await admin
          .from("customers")
          .select("id, dealership_id")
          .ilike("email", email.fromEmail)
          .order("created_at", { ascending: false })
          .limit(5);

        if (customerRows && customerRows.length > 0) {
          for (const cust of customerRows) {
            const { data: latestLead } = await admin
              .from("leads")
              .select("id, dealership_id")
              .eq("dealership_id", cust.dealership_id)
              .eq("customer_id", cust.id)
              .order("updated_at", { ascending: false })
              .limit(1)
              .maybeSingle();

            if (latestLead?.id && latestLead?.dealership_id) {
              targetLeadId = String(latestLead.id);
              targetDealershipId = String(latestLead.dealership_id);
              matchedBy = "sender_email";
              break;
            }
          }
        }
      }

      // 3. Optional Fallback: Brand-new email from an unknown buyer -> create a new CRM lead
      if (!targetLeadId) {
        let fallbackDealerId = process.env.CRM_DEFAULT_INBOUND_DEALERSHIP_ID?.trim() || null;

        // If not explicitly pinned, match by recipient email against dealership.email, or single dealership
        if (!fallbackDealerId && email.toAddresses.length > 0) {
          const { data: dealerMatch } = await admin
            .from("dealerships")
            .select("id")
            .in("email", email.toAddresses)
            .limit(1)
            .maybeSingle();

          if (dealerMatch?.id) {
            fallbackDealerId = String(dealerMatch.id);
          }
        }

        if (!fallbackDealerId) {
          const { data: allDealers } = await admin
            .from("dealerships")
            .select("id")
            .limit(2);
          if (allDealers && allDealers.length === 1) {
            fallbackDealerId = String(allDealers[0].id);
          }
        }

        if (fallbackDealerId && UUID_REGEX.test(fallbackDealerId)) {
          const { data: newCust } = await admin
            .from("customers")
            .insert({
              dealership_id: fallbackDealerId,
              name: email.fromName,
              email: email.fromEmail,
              phone: "",
            })
            .select("id")
            .single();

          if (newCust?.id) {
            const autoAssign = await resolveAutoAssigneeForLead({
              dealershipId: fallbackDealerId,
              rawSource: "website_enquiry",
              stage: "new",
            });

            const { data: newLead } = await admin
              .from("leads")
              .insert({
                dealership_id: fallbackDealerId,
                customer_id: newCust.id,
                assigned_user_id: autoAssign?.assignedUserId || null,
                stage: "new",
              })
              .select("id")
              .single();

            if (newLead?.id) {
              targetLeadId = String(newLead.id);
              targetDealershipId = fallbackDealerId;
              matchedBy = "new_lead";
              createdLeads += 1;

              void notifyOnNewLead({
                dealershipId: fallbackDealerId,
                leadId: targetLeadId,
                buyerName: email.fromName,
                buyerPhone: "",
                buyerEmail: email.fromEmail,
                source: "Inbound Email",
                message: `${email.subject}\n\n${email.body}`,
                assigneeName: autoAssign?.assigneeName,
                assigneeEmail: autoAssign?.assigneeEmail,
                ruleName: autoAssign?.ruleName,
              });
            }
          }
        }
      }

      if (!targetLeadId || !targetDealershipId) {
        skipped += 1;
        continue;
      }

      // Deduplicate webhook retries by rawMessageId
      const { data: existingActs } = await admin
        .from("lead_activities")
        .select("id, details")
        .eq("dealership_id", targetDealershipId)
        .eq("lead_id", targetLeadId)
        .order("created_at", { ascending: false })
        .limit(25);

      const alreadyRecorded = (existingActs || []).some((row) => {
        const d = row.details as Record<string, unknown> | null;
        return d?.rawMessageId && String(d.rawMessageId) === email.messageId;
      });

      if (alreadyRecorded) {
        skipped += 1;
        continue;
      }

      const nowIso = new Date().toISOString();

      await admin.from("lead_activities").insert({
        dealership_id: targetDealershipId,
        lead_id: targetLeadId,
        activity_type: "note",
        details: {
          channel: "email",
          direction: "inbound",
          fromEmail: email.fromEmail,
          fromName: email.fromName,
          subject: email.subject,
          body: email.body,
          rawMessageId: email.messageId,
          matchedBy,
          note: `Inbound email from ${email.fromName} (${email.fromEmail}): ${email.subject}`,
        },
      });

      await admin
        .from("leads")
        .update({ updated_at: nowIso })
        .eq("id", targetLeadId)
        .eq("dealership_id", targetDealershipId);

      processed += 1;
    } catch (err) {
      console.error("Inbound email processing error:", err);
      skipped += 1;
    }
  }

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }

  return NextResponse.json({
    ok: true,
    processed,
    createdLeads,
    skipped,
  });
}
