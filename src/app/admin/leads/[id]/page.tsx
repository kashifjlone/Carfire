import React from "react";
import { notFound } from "next/navigation";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  fetchTenantTeamMembers,
  fetchTenantVehicles,
} from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import { isWhatsAppCloudActiveForDealership } from "@/lib/whatsapp/service";
import {
  getLeadVehiclePassportAction,
  type LeadActivityEntry,
  type LeadTaskEntry,
} from "@/lib/crm/actions";
import { getGlobalLeads } from "@/lib/crm/leads-store";
import { LeadWorkspaceClient } from "@/components/admin/LeadWorkspaceClient";
import type { LeadItem } from "@/components/admin/LeadsKanban";
import type { ComposerChannel } from "@/lib/crm/omnichannel";

export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface LeadDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; channel?: string }>;
}

export default async function AdminLeadDetailPage({
  params,
  searchParams,
}: LeadDetailPageProps) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await getAuthenticatedTenantContext();

  const admin = createServiceRoleClient();
  let lead: LeadItem | null = null;
  let initialActivities: LeadActivityEntry[] = [];
  let initialTasks: LeadTaskEntry[] = [];

  const [teamMembers, branding, { vehicles }, metaSocialAccess, whatsappCloudConnected] =
    await Promise.all([
      fetchTenantTeamMembers(ctx.dealershipId),
      getStorefrontBrandingAction(ctx.dealershipId),
      fetchTenantVehicles(ctx.dealershipId),
      getMetaSocialSuiteAccess(ctx.dealershipId),
      isWhatsAppCloudActiveForDealership(ctx.dealershipId),
    ]);

  if (admin && UUID_REGEX.test(id)) {
    const [{ data: row }, { data: actRows }, { data: taskRows }] = await Promise.all([
      admin
        .from("leads")
        .select(
          "id, stage, customer_id, vehicle_id, assigned_user_id, created_at, customer:customers(id, name, email, phone), vehicle:vehicles(id, branch_id, slug, stock_number, year, make, model, total_price_cents)"
        )
        .eq("id", id)
        .eq("dealership_id", ctx.dealershipId)
        .maybeSingle(),
      admin
        .from("lead_activities")
        .select("id, activity_type, details, created_at")
        .eq("dealership_id", ctx.dealershipId)
        .eq("lead_id", id)
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("lead_tasks")
        .select("id, title, due_date, is_completed, created_at")
        .eq("dealership_id", ctx.dealershipId)
        .eq("lead_id", id)
        .order("due_date", { ascending: true })
        .limit(50),
    ]);

    if (row) {
      const cust = (
        Array.isArray(row.customer) ? row.customer[0] : row.customer
      ) as { id?: string; name?: string; email?: string; phone?: string } | null | undefined;
      const veh = (
        Array.isArray(row.vehicle) ? row.vehicle[0] : row.vehicle
      ) as {
        id?: string;
        branch_id?: string | null;
        slug?: string | null;
        stock_number?: string;
        year?: number;
        make?: string;
        model?: string;
      } | null | undefined;

      initialActivities = (actRows || []).map((a) => ({
        id: String(a.id),
        activityType: (a.activity_type as LeadActivityEntry["activityType"]) || "note",
        details: (a.details as Record<string, unknown>) || {},
        createdAt: String(a.created_at),
      }));

      initialTasks = (taskRows || []).map((t) => ({
        id: String(t.id),
        title: String(t.title),
        dueDate: String(t.due_date),
        isCompleted: Boolean(t.is_completed),
        createdAt: String(t.created_at),
      }));

      const chronologicalNotes = [...initialActivities]
        .reverse()
        .filter((a) => typeof a.details?.note === "string" && String(a.details.note).trim());
      const rawNote = chronologicalNotes[0] ? String(chronologicalNotes[0].details.note) : "";

      let derivedSource = "Website Enquiry";
      const firstActDetails = chronologicalNotes[0]?.details;
      if (firstActDetails?.channel === "meta_lead_ad") {
        derivedSource =
          firstActDetails.platform === "instagram"
            ? "Instagram Lead Ad"
            : "Facebook Lead Ad";
      } else if (firstActDetails?.channel === "messenger") {
        derivedSource = "Facebook Messenger";
      } else if (firstActDetails?.channel === "instagram") {
        derivedSource = "Instagram DM";
      } else if (
        firstActDetails?.channel === "whatsapp" &&
        firstActDetails?.direction === "inbound"
      ) {
        derivedSource = "WhatsApp";
      } else if (/^Live Chat from/i.test(rawNote)) {
        derivedSource = "Live Chat";
      } else if (/^Inbound email from/i.test(rawNote)) {
        derivedSource = "Inbound Email";
      } else if (/BUYER OFFER:/i.test(rawNote)) {
        derivedSource = "Online Offer";
      } else if (/Test Drive Requested/i.test(rawNote)) {
        derivedSource = "Test Drive Booking";
      } else if (/Source:\s*([^•]+)/i.test(rawNote)) {
        const m = rawNote.match(/Source:\s*([^•]+)/i);
        if (m?.[1]) derivedSource = m[1].trim();
      } else if (/trade-in/i.test(rawNote)) {
        derivedSource = "Trade-In Request";
      }

      const cleanedMessage = rawNote
        .replace(/^New enquiry received via website:\s*"?/i, "")
        .replace(/"$/, "")
        .trim();

      const vehTitle = veh?.year
        ? `${veh.year} ${veh.make || ""} ${veh.model || ""}`.trim()
        : undefined;

      lead = {
        id: String(row.id),
        customerId: cust?.id
          ? String(cust.id)
          : row.customer_id
          ? String(row.customer_id)
          : undefined,
        name: cust?.name || "Website Buyer",
        email: cust?.email || "",
        phone: cust?.phone || "",
        vehicleId: veh?.id ? String(veh.id) : row.vehicle_id ? String(row.vehicle_id) : undefined,
        vehicleBranchId: veh?.branch_id ? String(veh.branch_id) : undefined,
        vehicleSlug: veh?.slug ? String(veh.slug) : undefined,
        vehicleStockNumber: veh?.stock_number ? String(veh.stock_number) : undefined,
        vehicleTitle: vehTitle,
        assignedUserId: row.assigned_user_id ? String(row.assigned_user_id) : undefined,
        source: derivedSource,
        stage: (row.stage as LeadItem["stage"]) || "new",
        createdAt: String(row.created_at || new Date().toISOString()),
        message: cleanedMessage || undefined,
      };
    }
  } else {
    // Demo / in-memory lead fallback
    lead = getGlobalLeads().find((l) => l.id === id) ?? null;
  }

  if (!lead) {
    notFound();
  }

  const passportRes =
    lead.vehicleId || lead.vehicleStockNumber
      ? await getLeadVehiclePassportAction({
          dealershipId: ctx.dealershipId,
          vehicleId: lead.vehicleId,
          stockNumber: lead.vehicleStockNumber,
        })
      : { success: true, passport: null };

  const sellableVehicles = vehicles
    .filter((v) => !v.deleted_at && v.availability !== "sold")
    .map((v) => ({
      id: v.id,
      stockNumber: v.stock_number,
      vin: v.vin,
      year: v.year,
      make: v.make,
      model: v.model,
      variant: v.variant,
      totalPriceCents: v.total_price_cents,
      availability: v.availability,
      branchId: v.branch_id,
    }));

  const staffOptions = teamMembers
    .filter((m) => m.status === "active")
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
    }));

  const initialChannel: ComposerChannel | undefined =
    query.channel === "web_chat" ||
    query.channel === "sms" ||
    query.channel === "whatsapp" ||
    query.channel === "email" ||
    query.channel === "messenger" ||
    query.channel === "instagram"
      ? query.channel
      : undefined;

  return (
    <LeadWorkspaceClient
      initialLead={lead}
      initialActivities={initialActivities}
      initialTasks={initialTasks}
      initialVehiclePassport={passportRes.success ? passportRes.passport ?? null : null}
      dealershipId={ctx.dealershipId}
      dealershipName={ctx.dealershipName}
      staffMembers={staffOptions}
      branding={branding}
      vehicles={sellableVehicles}
      initialMobileSection={query.tab === "messages" ? "messages" : "details"}
      initialChannel={initialChannel}
      metaSocialEnabled={metaSocialAccess.enabled}
      whatsappCloudConnected={whatsappCloudConnected}
    />
  );
}
