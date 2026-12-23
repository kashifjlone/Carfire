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
  if (!expected) {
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
    multiTenantRouting: ["lead_uuid_tag", "dealership_slug", "custom_domain", "sender_email"],
    inboundDomainConfigured: Boolean(process.env.CRM_INBOUND_EMAIL_DOMAIN?.trim()),
    secretConfigured: Boolean(process.env.CRM_INBOUND_EMAIL_SECRET?.trim()),
  });
}

/**
 * Multi-Tenant Inbound Email Webhook (Brevo Inbound Parsing, Cloudflare Email Workers, Resend, Mailgun)
 *
 * Tenant isolation guarantees (AGENTS.md Rule 2):
 * - `dealership_id` is ALWAYS resolved from PostgreSQL (`leads`, `dealership_domains`, `dealerships`).
 * - Supports all 3 multi-tenant email tiers:
 *   1. Platform slug routing: `<slug>@inbound.carfire.co.uk` & `<slug>+<lead-uuid>@inbound.carfire.co.uk`
 *   2. Forwarding from dealer's own inbox (`sales@dealer.com.au` -> `<slug>@inbound.carfire.co.uk`)
 *   3. White-label custom domain routing (`leads@crm.dealer.com.au` / `reply+<uuid>@crm.dealer.com.au`)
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
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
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
      let matchedBy:
        | "reply_to_tag"
        | "custom_domain"
        | "dealership_slug"
        | "sender_email"
        | "new_lead" = "reply_to_tag";

      // 1. Exact Lead Match via Reply-To plus-address tag (`<slug>+<lead-uuid>@...` or `reply+<lead-uuid>@...`)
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

      // 2. Resolve Tenant Dealership cleanly BEFORE customer lookup (prevents cross-tenant bleed)
      if (!targetDealershipId) {
        // 2a. Custom Domain Match (`dealership_domains.hostname` or `dealerships.primary_domain`)
        if (email.customDomainCandidates.length > 0) {
          const { data: domainRow } = await admin
            .from("dealership_domains")
            .select("dealership_id")
            .in("hostname", email.customDomainCandidates)
            .in("status", ["verified", "active", "pending_dns"])
            .limit(1)
            .maybeSingle();

          if (domainRow?.dealership_id) {
            targetDealershipId = String(domainRow.dealership_id);
            matchedBy = "custom_domain";
          } else {
            const { data: primaryRow } = await admin
              .from("dealerships")
              .select("id")
              .in("primary_domain", email.customDomainCandidates)
              .limit(1)
              .maybeSingle();

            if (primaryRow?.id) {
              targetDealershipId = String(primaryRow.id);
              matchedBy = "custom_domain";
            }
          }
        }

        // 2b. Dealership Slug Match (`<slug>@inbound.carfire.co.uk` — Tier 1 & Tier 2 forwarding)
        if (!targetDealershipId && email.matchedSlug) {
          const { data: slugRow } = await admin
            .from("dealerships")
            .select("id")
            .eq("slug", email.matchedSlug)
            .maybeSingle();

          if (slugRow?.id) {
            targetDealershipId = String(slugRow.id);
            matchedBy = "dealership_slug";
          }
        }

        // 2c. Dealership Primary Contact Email Match
        if (!targetDealershipId && email.toAddresses.length > 0) {
          const { data: emailDealerRow } = await admin
            .from("dealerships")
            .select("id")
            .in("email", email.toAddresses)
            .limit(1)
            .maybeSingle();

          if (emailDealerRow?.id) {
            targetDealershipId = String(emailDealerRow.id);
            matchedBy = "custom_domain";
          }
        }
      }

      // 3. Match Existing Customer -> Latest Lead (strictly scoped to targetDealershipId when resolved)
      if (!targetLeadId) {
        let customerQuery = admin
          .from("customers")
          .select("id, dealership_id")
          .ilike("email", email.fromEmail)
          .order("created_at", { ascending: false })
          .limit(5);

        if (targetDealershipId) {
          customerQuery = customerQuery.eq("dealership_id", targetDealershipId);
        }

        const { data: customerRows } = await customerQuery;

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
              if (matchedBy === "reply_to_tag") {
                matchedBy = "sender_email";
              }
              break;
            }
          }
        }
      }

      // 4. New Cold Buyer Email -> Auto-create Customer + Lead inside the resolved dealership
      if (!targetLeadId) {
        let fallbackDealerId =
          targetDealershipId || process.env.CRM_DEFAULT_INBOUND_DEALERSHIP_ID?.trim() || null;

        if (!fallbackDealerId) {
          const { data: allDealers } = await admin.from("dealerships").select("id").limit(2);
          if (allDealers && allDealers.length === 1) {
            fallbackDealerId = String(allDealers[0].id);
          }
        }

        if (fallbackDealerId && UUID_REGEX.test(fallbackDealerId)) {
          // Reuse existing customer in that dealership if present, otherwise insert
          const { data: existingCust } = await admin
            .from("customers")
            .select("id")
            .eq("dealership_id", fallbackDealerId)
            .ilike("email", email.fromEmail)
            .maybeSingle();

          let customerId: string | null = existingCust?.id ? String(existingCust.id) : null;

          if (!customerId) {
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
            customerId = newCust?.id ? String(newCust.id) : null;
          }

          if (customerId) {
            const autoAssign = await resolveAutoAssigneeForLead({
              dealershipId: fallbackDealerId,
              rawSource: "website_enquiry",
              stage: "new",
            });

            const { data: newLead } = await admin
              .from("leads")
              .insert({
                dealership_id: fallbackDealerId,
                customer_id: customerId,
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
