"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import {
  GeneralEnquirySchema,
  TestDriveBookingSchema,
  VehicleOfferSchema,
} from "@/lib/validations/forms";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { checkFormRateLimit } from "@/lib/security/rate-limit";
import { addGlobalLead, removeGlobalLead, updateGlobalLeadStage } from "@/lib/crm/leads-store";
import { resolveAutoAssigneeForLead } from "@/lib/crm/assignment-actions";
import { notifyOnManualLeadAssignment, notifyOnNewLead } from "@/lib/crm/notifications";
import { upsertTenantCustomerContact } from "@/lib/crm/contact-upsert";
import { calculateStatutoryWarranty } from "@/lib/compliance/warranty-calculator";
import type { AustralianState } from "@/lib/types/compliance";
import type { LeadItem } from "@/components/admin/LeadsKanban";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FormSubmissionResult {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Server Action: Submit public buyer vehicle enquiry
 * Enforces the complete 6-stage security pipeline (Zod, honeypot, Turnstile, rate limit, CRM ingestion)
 */
export async function submitGeneralEnquiryAction(rawInput: unknown): Promise<FormSubmissionResult> {
  // 1. Zod validation & sanitisation (honeypot check included)
  const parseResult = GeneralEnquirySchema.safeParse(rawInput);
  if (!parseResult.success) {
    return {
      success: false,
      error: parseResult.error.errors.map((e) => e.message).join(", "),
    };
  }

  const data = parseResult.data;
  const headerStore = await headers();
  const clientIp = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

  // 2. Cloudflare Turnstile Verification
  const turnstileResult = await verifyTurnstileToken({
    token: data.turnstileToken,
    remoteIp: clientIp,
  });

  if (!turnstileResult.success) {
    return {
      success: false,
      error: "Security verification failed. Please refresh and try again.",
    };
  }

  // 3. Upstash Redis Rate Limiting (IP + email HMAC)
  const rateLimitResult = await checkFormRateLimit({
    dealershipId: data.dealershipId,
    clientIp,
    email: data.email,
  });

  if (!rateLimitResult.allowed) {
    return {
      success: false,
      error: "Too many submissions. Please wait before submitting another enquiry.",
    };
  }

  // 4. Ingest into CRM (Inquiries -> Customers -> Leads) via service-role (anon has zero base-table grants)
  const supabase = createServiceRoleClient() || (await createClient());

  // (a) Record raw immutable enquiry
  const { error: inqError } = await supabase
    .from("inquiries")
    .insert({
      dealership_id: data.dealershipId,
      vehicle_id: data.vehicleId || null,
      source: "website_enquiry_form",
      payload: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        message: data.message,
      },
      ip_address: clientIp,
    })
    .select("id")
    .single();

  if (inqError) {
    console.error("Enquiry insertion error:", inqError);
  }

  // (b) Auto-save or update customer contact (scoped to dealership, deduplicated by email/phone)
  const { customerId } = await upsertTenantCustomerContact(supabase, {
    dealershipId: data.dealershipId,
    name: data.name,
    email: data.email,
    phone: data.phone,
  });

  // (c) Create actionable lead (with automatic CRM rule assignment)
  if (customerId) {
    const autoAssign = await resolveAutoAssigneeForLead({
      dealershipId: data.dealershipId,
      rawSource: "website_enquiry",
      stage: "new",
      vehicleId: data.vehicleId,
    });

    const { data: lead } = await supabase
      .from("leads")
      .insert({
        dealership_id: data.dealershipId,
        customer_id: customerId,
        vehicle_id: data.vehicleId || null,
        assigned_user_id: autoAssign?.assignedUserId || null,
        stage: "new",
      })
      .select("id")
      .single();

    if (lead) {
      // Record initial activity
      await supabase.from("lead_activities").insert({
        dealership_id: data.dealershipId,
        lead_id: lead.id,
        activity_type: "note",
        details: {
          note: `New enquiry received via website: "${data.message || "General enquiry"}"`,
        },
      });

      if (autoAssign) {
        await supabase.from("lead_activities").insert({
          dealership_id: data.dealershipId,
          lead_id: lead.id,
          activity_type: "note",
          details: {
            note: `Auto-assigned to ${autoAssign.assigneeName} via rule "${autoAssign.ruleName}"`,
          },
        });
      }

      void notifyOnNewLead({
        dealershipId: data.dealershipId,
        leadId: String(lead.id),
        vehicleId: data.vehicleId,
        buyerName: data.name,
        buyerPhone: data.phone,
        buyerEmail: data.email,
        source: "Website Enquiry",
        message: data.message,
        assigneeName: autoAssign?.assigneeName,
        assigneeEmail: autoAssign?.assigneeEmail,
        ruleName: autoAssign?.ruleName,
      });
    }
  }

  try {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
  } catch {
    // Non-blocking outside request context
  }

  return {
    success: true,
    message: "Thank you! Your enquiry has been received. Our team will contact you shortly.",
  };
}

/**
 * Server Action: Update lead sales pipeline stage (Staff CRM)
 */
export async function updateLeadStageAction({
  dealershipId,
  leadId,
  stage,
}: {
  dealershipId: string;
  leadId: string;
  stage: "new" | "contacted" | "test_drive_booked" | "negotiating" | "won" | "lost";
}): Promise<{
  success: boolean;
  reassignedUserId?: string;
  reassignedName?: string;
  error?: string;
}> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  // Handle in-memory / demo leads (non-UUID IDs like "lead-1")
  if (!UUID_REGEX.test(leadId)) {
    updateGlobalLeadStage(leadId, stage);
    try {
      revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
    } catch {
      // Non-blocking outside request context
    }
    return { success: true };
  }

  const supabase = createServiceRoleClient() || (await createClient());

  // Fetch existing lead vehicle_id & assigned_user_id so stage-specific routing rules can hand off automatically
  const { data: existingLead } = await supabase
    .from("leads")
    .select("vehicle_id, assigned_user_id")
    .eq("id", leadId)
    .eq("dealership_id", dealershipId)
    .maybeSingle();

  const stageHandoff = await resolveAutoAssigneeForLead({
    dealershipId,
    stage,
    vehicleId: existingLead?.vehicle_id ? String(existingLead.vehicle_id) : undefined,
    onlyStageRules: true,
  });

  const shouldReassign = Boolean(
    stageHandoff &&
      stageHandoff.assignedUserId &&
      stageHandoff.assignedUserId !== existingLead?.assigned_user_id
  );

  const updatePayload: Record<string, unknown> = {
    stage,
    updated_at: new Date().toISOString(),
  };
  if (shouldReassign && stageHandoff) {
    updatePayload.assigned_user_id = stageHandoff.assignedUserId;
  }

  const { error } = await supabase
    .from("leads")
    .update(updatePayload)
    .eq("id", leadId)
    .eq("dealership_id", dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  // Log stage change activity
  await supabase.from("lead_activities").insert({
    dealership_id: dealershipId,
    lead_id: leadId,
    activity_type: "status_change",
    details: { stage },
  });

  if (shouldReassign && stageHandoff) {
    await supabase.from("lead_activities").insert({
      dealership_id: dealershipId,
      lead_id: leadId,
      activity_type: "note",
      details: {
        note: `Stage handoff (${stage}): Auto-assigned to ${stageHandoff.assigneeName}${
          stageHandoff.teamName ? ` (${stageHandoff.teamName})` : ""
        } via rule "${stageHandoff.ruleName}"`,
      },
    });

    void notifyOnManualLeadAssignment({
      dealershipId,
      leadId,
      assignedUserId: stageHandoff.assignedUserId,
      assigneeName: stageHandoff.assigneeName,
    });
  }

  try {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
  } catch {
    // Non-blocking outside request context
  }

  return {
    success: true,
    reassignedUserId: shouldReassign ? stageHandoff?.assignedUserId : undefined,
    reassignedName: shouldReassign ? stageHandoff?.assigneeName : undefined,
  };
}

export interface LeadActivityEntry {
  id: string;
  activityType: "note" | "status_change" | "email_sent" | "whatsapp_click" | "call_logged";
  details: Record<string, unknown>;
  createdAt: string;
}

/**
 * Server Action: Create a manual walk-in, phone, or external portal lead (Staff CRM)
 */
export async function createManualLeadAction(input: {
  dealershipId: string;
  name: string;
  phone: string;
  email?: string;
  source: string;
  vehicleId?: string;
  vehicleTitle?: string;
  message?: string;
}): Promise<{ success: boolean; lead?: LeadItem; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], input.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const name = input.name.trim();
  const phone = input.phone.trim();
  const email = (input.email || "").trim().toLowerCase();
  const source = input.source.trim() || "Walk-In";
  const validVehicleId = input.vehicleId && UUID_REGEX.test(input.vehicleId) ? input.vehicleId : undefined;
  const vehicleTitle = input.vehicleTitle?.trim() || undefined;
  const message = input.message?.trim() || undefined;

  if (name.length < 2 || phone.length < 6) {
    return { success: false, error: "Buyer name and phone number are required." };
  }

  const supabase = createServiceRoleClient();
  if (!supabase || process.env.NODE_ENV === "test") {
    const newLead: LeadItem = {
      id: `lead-${Date.now()}`,
      name,
      email: email || "",
      phone,
      vehicleId: validVehicleId,
      vehicleTitle,
      source,
      stage: "new",
      createdAt: new Date().toISOString(),
      message,
    };
    addGlobalLead(newLead);
    return { success: true, lead: newLead };
  }

  const { customerId, error: custErr } = await upsertTenantCustomerContact(supabase, {
    dealershipId: input.dealershipId,
    name,
    email,
    phone,
  });

  if (!customerId) {
    return { success: false, error: custErr || "Failed to save customer contact." };
  }

  const autoAssign = await resolveAutoAssigneeForLead({
    dealershipId: input.dealershipId,
    rawSource: source,
    stage: "new",
    vehicleId: validVehicleId,
  });

  const { data: leadRow, error: leadErr } = await supabase
    .from("leads")
    .insert({
      dealership_id: input.dealershipId,
      customer_id: customerId,
      vehicle_id: validVehicleId || null,
      assigned_user_id: autoAssign?.assignedUserId || null,
      stage: "new",
    })
    .select("id, created_at")
    .single();

  if (leadErr || !leadRow) {
    return { success: false, error: leadErr?.message || "Failed to create lead." };
  }

  const noteText = [
    `Source: ${source}`,
    vehicleTitle ? `Vehicle: ${vehicleTitle}` : null,
    message ? `Notes: ${message}` : null,
  ]
    .filter(Boolean)
    .join(" • ");

  await supabase.from("lead_activities").insert({
    dealership_id: input.dealershipId,
    lead_id: leadRow.id,
    user_id: rbac.context?.userId || null,
    activity_type: "note",
    details: { note: noteText },
  });

  if (autoAssign) {
    await supabase.from("lead_activities").insert({
      dealership_id: input.dealershipId,
      lead_id: leadRow.id,
      user_id: rbac.context?.userId || null,
      activity_type: "note",
      details: {
        note: `Auto-assigned to ${autoAssign.assigneeName} via rule "${autoAssign.ruleName}"`,
      },
    });
  }

  void notifyOnNewLead({
    dealershipId: input.dealershipId,
    leadId: String(leadRow.id),
    buyerName: name,
    buyerPhone: phone,
    buyerEmail: email || undefined,
    vehicleTitle,
    source,
    message,
    assigneeName: autoAssign?.assigneeName,
    assigneeEmail: autoAssign?.assigneeEmail,
    ruleName: autoAssign?.ruleName,
  });

  try {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
    revalidatePath("/admin");
  } catch {
    // Non-blocking
  }

  return {
    success: true,
    lead: {
      id: String(leadRow.id),
      customerId,
      name,
      email: email || "",
      phone,
      vehicleId: validVehicleId,
      vehicleTitle,
      assignedUserId: autoAssign?.assignedUserId,
      source,
      stage: "new",
      createdAt: String(leadRow.created_at),
      message,
    },
  };
}

/**
 * Server Action: Fetch activity timeline for a lead
 */
export async function getLeadActivitiesAction(params: {
  dealershipId: string;
  leadId: string;
}): Promise<{ success: boolean; activities: LeadActivityEntry[] }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized || !UUID_REGEX.test(params.leadId)) {
    return { success: true, activities: [] };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { success: true, activities: [] };

  const { data, error } = await supabase
    .from("lead_activities")
    .select("id, activity_type, details, created_at")
    .eq("dealership_id", params.dealershipId)
    .eq("lead_id", params.leadId)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error || !data) return { success: true, activities: [] };

  return {
    success: true,
    activities: data.map((row) => ({
      id: String(row.id),
      activityType: row.activity_type as LeadActivityEntry["activityType"],
      details: (row.details as Record<string, unknown>) || {},
      createdAt: String(row.created_at),
    })),
  };
}

/**
 * Server Action: Add an internal sales note or log a call on a lead
 */
export async function addLeadNoteAction(params: {
  dealershipId: string;
  leadId: string;
  note: string;
  activityType?: "note" | "call_logged";
}): Promise<{ success: boolean; activity?: LeadActivityEntry; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const cleanNote = params.note.trim();
  if (!cleanNote) {
    return { success: false, error: "Note cannot be empty." };
  }

  const activityType = params.activityType || "note";

  if (!UUID_REGEX.test(params.leadId)) {
    return {
      success: true,
      activity: {
        id: `act-${Date.now()}`,
        activityType,
        details: { note: cleanNote },
        createdAt: new Date().toISOString(),
      },
    };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) {
    return { success: false, error: "Database unavailable." };
  }

  const { data, error } = await supabase
    .from("lead_activities")
    .insert({
      dealership_id: params.dealershipId,
      lead_id: params.leadId,
      user_id: rbac.context?.userId || null,
      activity_type: activityType,
      details: { note: cleanNote },
    })
    .select("id, activity_type, details, created_at")
    .single();

  if (error || !data) {
    return { success: false, error: error?.message || "Failed to save note." };
  }

  return {
    success: true,
    activity: {
      id: String(data.id),
      activityType: data.activity_type as LeadActivityEntry["activityType"],
      details: (data.details as Record<string, unknown>) || {},
      createdAt: String(data.created_at),
    },
  };
}

/**
 * Shared internal helper to ingest a verified public storefront lead into CRM.
 */
async function ingestVerifiedPublicLead(params: {
  dealershipId: string;
  vehicleId?: string;
  vehicleTitle: string;
  name: string;
  email: string;
  phone: string;
  stage: "new" | "test_drive_booked";
  source: string;
  activityNote: string;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  if (!supabase || process.env.NODE_ENV === "test") {
    addGlobalLead({
      id: `lead-${Date.now()}`,
      name: params.name,
      email: params.email,
      phone: params.phone,
      vehicleTitle: params.vehicleTitle,
      source: params.source,
      stage: params.stage,
      createdAt: new Date().toISOString(),
      message: params.activityNote,
    });
    return;
  }

  const { customerId } = await upsertTenantCustomerContact(supabase, {
    dealershipId: params.dealershipId,
    name: params.name,
    email: params.email,
    phone: params.phone,
  });

  if (customerId) {
    const autoAssign = await resolveAutoAssigneeForLead({
      dealershipId: params.dealershipId,
      rawSource: params.source,
      stage: params.stage,
      vehicleId: params.vehicleId,
    });

    const { data: lead } = await supabase
      .from("leads")
      .insert({
        dealership_id: params.dealershipId,
        customer_id: customerId,
        vehicle_id: params.vehicleId || null,
        assigned_user_id: autoAssign?.assignedUserId || null,
        stage: params.stage,
      })
      .select("id")
      .single();

    if (lead) {
      await supabase.from("lead_activities").insert({
        dealership_id: params.dealershipId,
        lead_id: lead.id,
        activity_type: "note",
        details: { note: params.activityNote },
      });

      if (autoAssign) {
        await supabase.from("lead_activities").insert({
          dealership_id: params.dealershipId,
          lead_id: lead.id,
          activity_type: "note",
          details: {
            note: `Auto-assigned to ${autoAssign.assigneeName} via rule "${autoAssign.ruleName}"`,
          },
        });
      }

      void notifyOnNewLead({
        dealershipId: params.dealershipId,
        leadId: String(lead.id),
        buyerName: params.name,
        buyerPhone: params.phone,
        buyerEmail: params.email,
        vehicleTitle: params.vehicleTitle,
        source: params.source,
        message: params.activityNote,
        assigneeName: autoAssign?.assigneeName,
        assigneeEmail: autoAssign?.assigneeEmail,
        ruleName: autoAssign?.ruleName,
      });
    }
  }

  try {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
    revalidatePath("/admin");
  } catch {
    // Non-blocking outside request context
  }
}

/**
 * Server Action: Submit public buyer Test Drive booking
 * Enforces Zod + Honeypot + Cloudflare Turnstile + Upstash Rate Limit + CRM ingestion (`test_drive_booked`)
 */
export async function submitTestDriveBookingAction(
  rawInput: unknown
): Promise<FormSubmissionResult> {
  const parsed = TestDriveBookingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(", "),
    };
  }

  const data = parsed.data;
  const headerStore = await headers();
  const clientIp = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

  const turnstileResult = await verifyTurnstileToken({
    token: data.turnstileToken,
    remoteIp: clientIp,
  });
  if (!turnstileResult.success) {
    return {
      success: false,
      error: "Security verification failed. Please complete the Turnstile check and try again.",
    };
  }

  const rateLimit = await checkFormRateLimit({
    dealershipId: data.dealershipId,
    clientIp,
    email: data.email,
  });
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Too many booking requests. Please wait a few minutes and try again.",
    };
  }

  const note = [
    `Test Drive Requested for ${data.preferredDate} at ${data.preferredTime}`,
    `${data.vehicleTitle}${data.stockNumber ? ` (#${data.stockNumber})` : ""}`,
    data.notes ? `Notes: ${data.notes}` : null,
  ]
    .filter(Boolean)
    .join(" • ");

  await ingestVerifiedPublicLead({
    dealershipId: data.dealershipId,
    vehicleId: data.vehicleId,
    vehicleTitle: data.vehicleTitle,
    name: data.name,
    email: data.email,
    phone: data.phone,
    stage: "test_drive_booked",
    source: "Test Drive Booking",
    activityNote: note,
  });

  return {
    success: true,
    message: `Test drive requested for ${data.preferredDate} at ${data.preferredTime}! Our team will confirm shortly.`,
  };
}

/**
 * Server Action: Submit structured public buyer Offer ("Make an Offer")
 * Enforces Zod + Honeypot + Cloudflare Turnstile + Upstash Rate Limit + CRM ingestion (`new`)
 */
export async function submitVehicleOfferAction(
  rawInput: unknown
): Promise<FormSubmissionResult> {
  const parsed = VehicleOfferSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(", "),
    };
  }

  const data = parsed.data;
  const headerStore = await headers();
  const clientIp = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

  const turnstileResult = await verifyTurnstileToken({
    token: data.turnstileToken,
    remoteIp: clientIp,
  });
  if (!turnstileResult.success) {
    return {
      success: false,
      error: "Security verification failed. Please complete the Turnstile check and try again.",
    };
  }

  const rateLimit = await checkFormRateLimit({
    dealershipId: data.dealershipId,
    clientIp,
    email: data.email,
  });
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Too many offer submissions. Please wait a few minutes and try again.",
    };
  }

  const offerAud = `$${Math.round(data.offerPriceCents / 100).toLocaleString("en-AU")}`;
  const advAud = `$${Math.round(data.advertisedPriceCents / 100).toLocaleString("en-AU")}`;
  const note = [
    `BUYER OFFER: ${offerAud} Drive Away (Advertised: ${advAud})`,
    `${data.vehicleTitle}${data.stockNumber ? ` (#${data.stockNumber})` : ""}`,
    data.notes ? `Buyer Notes: ${data.notes}` : null,
  ]
    .filter(Boolean)
    .join(" • ");

  await ingestVerifiedPublicLead({
    dealershipId: data.dealershipId,
    vehicleId: data.vehicleId,
    vehicleTitle: data.vehicleTitle,
    name: data.name,
    email: data.email,
    phone: data.phone,
    stage: "new",
    source: "Online Offer",
    activityNote: note,
  });

  return {
    success: true,
    message: `Your ${offerAud} Drive Away offer has been submitted! Our sales manager will respond shortly.`,
  };
}

export interface LeadTaskEntry {
  id: string;
  title: string;
  dueDate: string;
  isCompleted: boolean;
  createdAt: string;
}

/**
 * Server Action: Delete a spam or duplicate CRM lead (Owner / Admin / Manager)
 */
export async function deleteLeadAction(params: {
  dealershipId: string;
  leadId: string;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (!UUID_REGEX.test(params.leadId)) {
    removeGlobalLead(params.leadId);
    try {
      revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
      revalidatePath("/admin");
    } catch {
      // Non-blocking
    }
    return { success: true };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { success: false, error: "Database unavailable." };

  const { error } = await supabase
    .from("leads")
    .delete()
    .eq("id", params.leadId)
    .eq("dealership_id", params.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  try {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
    revalidatePath("/admin");
  } catch {
    // Non-blocking
  }
  return { success: true };
}

/**
 * Server Action: Assign a salesperson to a lead
 */
export async function assignLeadStaffAction(params: {
  dealershipId: string;
  leadId: string;
  assignedUserId: string | null;
  assigneeName?: string;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (!UUID_REGEX.test(params.leadId)) {
    return { success: true };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { success: false, error: "Database unavailable." };

  const validStaffUuid =
    params.assignedUserId && UUID_REGEX.test(params.assignedUserId) ? params.assignedUserId : null;

  const { error } = await supabase
    .from("leads")
    .update({
      assigned_user_id: validStaffUuid,
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.leadId)
    .eq("dealership_id", params.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  await supabase.from("lead_activities").insert({
    dealership_id: params.dealershipId,
    lead_id: params.leadId,
    user_id: rbac.context?.userId && UUID_REGEX.test(rbac.context.userId) ? rbac.context.userId : null,
    activity_type: "note",
    details: {
      note: params.assigneeName
        ? `Lead assigned to ${params.assigneeName}`
        : "Lead unassigned",
    },
  });

  if (validStaffUuid) {
    void notifyOnManualLeadAssignment({
      dealershipId: params.dealershipId,
      leadId: params.leadId,
      assignedUserId: validStaffUuid,
      assigneeName: params.assigneeName,
    });
  }

  try {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/inventory");
  } catch {
    // Non-blocking
  }
  return { success: true };
}

/**
 * Server Action: Fetch follow-up tasks / reminders for a lead
 */
export async function getLeadTasksAction(params: {
  dealershipId: string;
  leadId: string;
}): Promise<{ success: boolean; tasks: LeadTaskEntry[] }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized || !UUID_REGEX.test(params.leadId)) {
    return { success: true, tasks: [] };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { success: true, tasks: [] };

  const { data, error } = await supabase
    .from("lead_tasks")
    .select("id, title, due_date, is_completed, created_at")
    .eq("dealership_id", params.dealershipId)
    .eq("lead_id", params.leadId)
    .order("due_date", { ascending: true })
    .limit(25);

  if (error || !data) return { success: true, tasks: [] };

  return {
    success: true,
    tasks: data.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      dueDate: String(row.due_date),
      isCompleted: Boolean(row.is_completed),
      createdAt: String(row.created_at),
    })),
  };
}

/**
 * Server Action: Add a follow-up reminder task on a lead
 */
export async function addLeadTaskAction(params: {
  dealershipId: string;
  leadId: string;
  title: string;
  dueDate: string;
}): Promise<{ success: boolean; task?: LeadTaskEntry; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const title = params.title.trim();
  if (title.length < 2) {
    return { success: false, error: "Task title is required." };
  }

  const dueIso = params.dueDate
    ? new Date(`${params.dueDate}T09:00:00`).toISOString()
    : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  if (!UUID_REGEX.test(params.leadId)) {
    return {
      success: true,
      task: {
        id: `task-${Date.now()}`,
        title,
        dueDate: dueIso,
        isCompleted: false,
        createdAt: new Date().toISOString(),
      },
    };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { success: false, error: "Database unavailable." };

  const { data, error } = await supabase
    .from("lead_tasks")
    .insert({
      dealership_id: params.dealershipId,
      lead_id: params.leadId,
      assigned_user_id:
        rbac.context?.userId && UUID_REGEX.test(rbac.context.userId) ? rbac.context.userId : null,
      title,
      due_date: dueIso,
      is_completed: false,
    })
    .select("id, title, due_date, is_completed, created_at")
    .single();

  if (error || !data) {
    return { success: false, error: error?.message || "Failed to create task." };
  }

  return {
    success: true,
    task: {
      id: String(data.id),
      title: String(data.title),
      dueDate: String(data.due_date),
      isCompleted: Boolean(data.is_completed),
      createdAt: String(data.created_at),
    },
  };
}

/**
 * Server Action: Mark a follow-up task complete or incomplete
 */
export async function toggleLeadTaskAction(params: {
  dealershipId: string;
  taskId: string;
  isCompleted: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (!UUID_REGEX.test(params.taskId)) {
    return { success: true };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { success: false, error: "Database unavailable." };

  const { error } = await supabase
    .from("lead_tasks")
    .update({ is_completed: params.isCompleted })
    .eq("id", params.taskId)
    .eq("dealership_id", params.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

export interface LeadVehiclePassportSummary {
  id: string;
  slug: string;
  title: string;
  stockNumber: string;
  vin: string;
  year: number;
  make: string;
  model: string;
  variant?: string;
  condition?: string;
  bodyType: string;
  transmission: string;
  fuelType: string;
  odometerKm: number;
  totalDriveAwayCents: number;
  egcCents?: number | null;
  availability: string;
  publicationStatus: string;
  ppsrStatus: string;
  branchName: string;
  branchState: AustralianState;
  warrantyClass: string;
  warrantySummary: string;
  description?: string | null;
}

/**
 * Server Action: Fetch text-only Digital Vehicle Passport details for a lead's interested vehicle.
 * Strictly tenant-scoped and excludes `vehicle_private` cost/margin columns (AGENTS.md Rule 2).
 */
export async function getLeadVehiclePassportAction(params: {
  dealershipId: string;
  vehicleId?: string;
  stockNumber?: string;
}): Promise<{ success: boolean; passport?: LeadVehiclePassportSummary | null; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const hasValidUuid = Boolean(params.vehicleId && UUID_REGEX.test(params.vehicleId));
  const cleanStock = params.stockNumber?.trim() || "";
  if (!hasValidUuid && !cleanStock) {
    return { success: true, passport: null };
  }

  const supabase = createServiceRoleClient();
  if (!supabase) return { success: true, passport: null };

  const selectCols =
    "id, slug, branch_id, stock_number, vin, year, make, model, variant, condition, body_type, transmission, fuel_type, odometer_km, total_price_cents, egc_price_cents, availability, publication_status, ppsr_status, public_description";

  let query = supabase
    .from("vehicles")
    .select(selectCols)
    .eq("dealership_id", params.dealershipId);

  if (hasValidUuid) {
    query = query.eq("id", params.vehicleId!);
  } else {
    query = query.eq("stock_number", cleanStock);
  }

  const { data: v, error } = await query.maybeSingle();

  if (error || !v) {
    return { success: true, passport: null };
  }

  const { data: branchObj } = v.branch_id
    ? await supabase
        .from("branches")
        .select("name, state")
        .eq("id", v.branch_id)
        .eq("dealership_id", params.dealershipId)
        .maybeSingle()
    : { data: null };

  const branchState = (branchObj?.state as AustralianState) || "NSW";

  const warranty = calculateStatutoryWarranty({
    state: branchState,
    year: Number(v.year),
    odometerKm: Number(v.odometer_km || 0),
    bodyType: String(v.body_type || "sedan"),
  });

  const title = `${v.year} ${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ""}`.trim();

  return {
    success: true,
    passport: {
      id: String(v.id),
      slug: String(v.slug || ""),
      title,
      stockNumber: String(v.stock_number || ""),
      vin: String(v.vin || ""),
      year: Number(v.year),
      make: String(v.make || ""),
      model: String(v.model || ""),
      variant: v.variant ? String(v.variant) : undefined,
      condition: v.condition ? String(v.condition) : undefined,
      bodyType: String(v.body_type || ""),
      transmission: String(v.transmission || ""),
      fuelType: String(v.fuel_type || ""),
      odometerKm: Number(v.odometer_km || 0),
      totalDriveAwayCents: Number(v.total_price_cents || 0),
      egcCents: v.egc_price_cents != null ? Number(v.egc_price_cents) : null,
      availability: String(v.availability || "available"),
      publicationStatus: String(v.publication_status || "draft"),
      ppsrStatus: String(v.ppsr_status || "not_checked"),
      branchName: branchObj?.name ? String(branchObj.name) : "Main Yard",
      branchState,
      warrantyClass: warranty.warrantyClass,
      warrantySummary: warranty.summaryText,
      description: v.public_description ? String(v.public_description) : null,
    },
  };
}
