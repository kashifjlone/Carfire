import React from "react";
import { LeadsKanban } from "@/components/admin/LeadsKanban";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import {
  fetchTenantLeads,
  fetchTenantTeamMembers,
  fetchTenantVehicles,
} from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { fetchLeadAssignmentRulesAction } from "@/lib/crm/assignment-actions";

export const dynamic = "force-dynamic";

export default async function AdminLeadsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ leads, source }, { vehicles }, teamMembers, branding, rulesRes] = await Promise.all([
    fetchTenantLeads(ctx.dealershipId),
    fetchTenantVehicles(ctx.dealershipId),
    fetchTenantTeamMembers(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
    fetchLeadAssignmentRulesAction(ctx.dealershipId),
  ]);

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

  const staffOptions = teamMembers.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
  }));

  return (
    <LeadsKanban
      initialLeads={leads}
      dealershipId={ctx.dealershipId}
      dealershipName={ctx.dealershipName}
      dataSource={source}
      branding={branding}
      vehicles={sellableVehicles}
      staffMembers={staffOptions}
      initialAssignmentRules={rulesRes.rules}
    />
  );
}
