import { createServiceRoleClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { fetchTenantTeamMembers } from "@/lib/supabase/queries";
import { broadcastNewLead } from "@/lib/realtime/publish";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NewLeadNotificationInput {
  dealershipId: string;
  leadId?: string;
  vehicleId?: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  vehicleTitle?: string;
  source: string;
  message?: string;
  assigneeName?: string;
  assigneeEmail?: string;
  ruleName?: string;
}

export interface BuiltNotificationEmail {
  toEmail: string;
  toName: string;
  subject: string;
  textContent: string;
}

/**
 * Pure helper to construct a consistent, actionable CRM notification email payload.
 */
export function buildNewLeadEmailPayload(params: {
  recipientEmail: string;
  recipientName: string;
  dealershipName: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  vehicleTitle?: string;
  source: string;
  message?: string;
  assigneeName?: string;
  ruleName?: string;
}): BuiltNotificationEmail {
  const vehicleLabel = params.vehicleTitle?.trim() || "General Dealership Enquiry";
  const isAssigned = Boolean(params.assigneeName);
  const tag = isAssigned ? "Lead Assigned" : "New Lead";
  const subject = `[${tag}] ${params.source}: ${params.buyerName} — ${vehicleLabel}`;

  const lines = [
    `Hi ${params.recipientName},`,
    "",
    isAssigned
      ? `A new CRM lead at ${params.dealershipName} has been automatically assigned to ${params.assigneeName}${params.ruleName ? ` (Rule: "${params.ruleName}")` : ""}.`
      : `A new buyer enquiry has arrived in your ${params.dealershipName} CRM.`,
    "",
    `Buyer Name: ${params.buyerName}`,
    `Phone: ${params.buyerPhone || "Not provided"}`,
    `Email: ${params.buyerEmail || "Not provided"}`,
    `Source: ${params.source}`,
    `Vehicle: ${vehicleLabel}`,
  ];

  if (params.message?.trim()) {
    lines.push("", `Message / Details:`, params.message.trim());
  }

  lines.push(
    "",
    "Open your Carfire DMS CRM (/admin/leads) to respond immediately.",
    "— Carfire Automated CRM Alerts"
  );

  return {
    toEmail: params.recipientEmail,
    toName: params.recipientName,
    subject,
    textContent: lines.join("\n"),
  };
}

/**
 * Non-blocking automated CRM notification dispatcher.
 * Sends a Brevo transactional email to the auto-assigned team member (if any),
 * or falls back to the dealership's primary contact email.
 */
export async function notifyOnNewLead(input: NewLeadNotificationInput): Promise<void> {
  if (process.env.NODE_ENV === "test") return;

  // Fire instant WebSocket push alert to connected CRM tabs (zero DB overhead)
  void broadcastNewLead({
    dealershipId: input.dealershipId,
    leadId: input.leadId,
    source: input.source,
  });

  try {
    const admin = createServiceRoleClient();
    let dealershipName = "Your Dealership";
    let dealershipEmail = process.env.BREVO_SENDER_EMAIL || "";
    let resolvedVehicleTitle = input.vehicleTitle?.trim() || "";

    if (admin && UUID_REGEX.test(input.dealershipId)) {
      const [{ data: dealer }, vehicleLookup] = await Promise.all([
        admin
          .from("dealerships")
          .select("name, email")
          .eq("id", input.dealershipId)
          .maybeSingle(),
        !resolvedVehicleTitle && input.vehicleId && UUID_REGEX.test(input.vehicleId)
          ? admin
              .from("vehicles")
              .select("year, make, model, variant")
              .eq("id", input.vehicleId)
              .eq("dealership_id", input.dealershipId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      if (dealer) {
        dealershipName = String(dealer.name || dealershipName);
        if (dealer.email) {
          dealershipEmail = String(dealer.email);
        }
      }
      if (vehicleLookup?.data) {
        const v = vehicleLookup.data as {
          year?: number;
          make?: string;
          model?: string;
          variant?: string;
        };
        resolvedVehicleTitle = `${v.year || ""} ${v.make || ""} ${v.model || ""} ${v.variant || ""}`.trim();
      }
    }

    const recipientEmail = input.assigneeEmail?.trim() || dealershipEmail.trim();
    if (!recipientEmail || !recipientEmail.includes("@")) {
      return;
    }

    const recipientName = input.assigneeName?.trim() || dealershipName;
    const payload = buildNewLeadEmailPayload({
      recipientEmail,
      recipientName,
      dealershipName,
      buyerName: input.buyerName,
      buyerPhone: input.buyerPhone,
      buyerEmail: input.buyerEmail,
      vehicleTitle: resolvedVehicleTitle || undefined,
      source: input.source,
      message: input.message,
      assigneeName: input.assigneeName,
      ruleName: input.ruleName,
    });

    const result = await sendTransactionalEmail(payload);

    if (result.success && admin && input.leadId && UUID_REGEX.test(input.leadId)) {
      await admin.from("lead_activities").insert({
        dealership_id: input.dealershipId,
        lead_id: input.leadId,
        activity_type: "email_sent",
        details: {
          note: `Automated email alert sent to ${recipientName} (${recipientEmail}) [${result.mode}]`,
        },
      });
    }
  } catch (err) {
    console.error("Automated lead notification dispatch failed:", err);
  }
}

/**
 * Sends a notification email when a manager manually assigns a lead to a staff member.
 */
export async function notifyOnManualLeadAssignment(params: {
  dealershipId: string;
  leadId: string;
  assignedUserId: string;
  assigneeName?: string;
}): Promise<void> {
  if (process.env.NODE_ENV === "test") return;

  try {
    const admin = createServiceRoleClient();
    if (!admin || !UUID_REGEX.test(params.dealershipId) || !UUID_REGEX.test(params.leadId)) {
      return;
    }

    const [members, { data: dealer }, { data: leadRow }] = await Promise.all([
      fetchTenantTeamMembers(params.dealershipId),
      admin
        .from("dealerships")
        .select("name")
        .eq("id", params.dealershipId)
        .maybeSingle(),
      admin
        .from("leads")
        .select("customers(name, phone, email), vehicles(year, make, model, variant)")
        .eq("id", params.leadId)
        .eq("dealership_id", params.dealershipId)
        .maybeSingle(),
    ]);

    const staff = members.find((m) => m.id === params.assignedUserId);
    if (!staff?.email || !staff.email.includes("@")) return;

    const customer = (
      Array.isArray(leadRow?.customers) ? leadRow?.customers[0] : leadRow?.customers
    ) as { name?: string; phone?: string; email?: string } | null | undefined;
    const vehicle = (
      Array.isArray(leadRow?.vehicles) ? leadRow?.vehicles[0] : leadRow?.vehicles
    ) as { year?: number; make?: string; model?: string; variant?: string } | null | undefined;

    const vehicleTitle = vehicle
      ? `${vehicle.year || ""} ${vehicle.make || ""} ${vehicle.model || ""} ${vehicle.variant || ""}`.trim()
      : undefined;

    const payload = buildNewLeadEmailPayload({
      recipientEmail: staff.email,
      recipientName: params.assigneeName || staff.name,
      dealershipName: String(dealer?.name || "Your Dealership"),
      buyerName: customer?.name || "Buyer",
      buyerPhone: customer?.phone || "",
      buyerEmail: customer?.email || "",
      vehicleTitle,
      source: "Manual CRM Assignment",
      assigneeName: params.assigneeName || staff.name,
    });

    await sendTransactionalEmail(payload);
  } catch (err) {
    console.error("Manual assignment email alert failed:", err);
  }
}
