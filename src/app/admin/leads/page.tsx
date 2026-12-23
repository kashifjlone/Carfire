import React from "react";
import { LeadsKanban } from "@/components/admin/LeadsKanban";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { getEffectiveBranchScope } from "@/lib/branches/scope";
import {
  fetchTenantLeads,
  fetchTenantTeamMembers,
  fetchTenantVehicles,
} from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import {
  fetchCrmTeamsAction,
  fetchLeadAssignmentRulesAction,
} from "@/lib/crm/assignment-actions";

export const dynamic = "force-dynamic";

export default async function AdminLeadsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const branchScope = await getEffectiveBranchScope({
    userId: ctx.userId,
    dealershipId: ctx.dealershipId,
    role: ctx.role,
  });

  const selectedBranchId =
    branchScope.effectiveBranchId &&
    branchScope.effectiveBranchId !== "all" &&
    branchScope.effectiveBranchId !== "none"
      ? branchScope.effectiveBranchId
      : null;

  const [{ leads, source }, { vehicles }, teamMembers, branding, rulesRes, teamsRes] =
    await Promise.all([
      fetchTenantLeads(ctx.dealershipId, selectedBranchId),
      fetchTenantVehicles(ctx.dealershipId),
      fetchTenantTeamMembers(ctx.dealershipId),
      getStorefrontBrandingAction(ctx.dealershipId),
      fetchLeadAssignmentRulesAction(ctx.dealershipId),
      fetchCrmTeamsAction(ctx.dealershipId),
    ]);

  const sellableVehicles = vehicles
    .filter(
      (v) =>
        !v.deleted_at &&
        v.availability !== "sold" &&
        (!selectedBranchId || !v.branch_id || v.branch_id === selectedBranchId)
    )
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

  return (
    <LeadsKanban
      initialLeads={leads}
      dealershipId={ctx.dealershipId}
      dealershipName={ctx.dealershipName}
      dealershipSlug={ctx.dealershipSlug}
      primaryDomain={ctx.primaryDomain}
      platformInboundDomain={process.env.CRM_INBOUND_EMAIL_DOMAIN || "inbound.carfire.co.uk"}
      currentUserId={ctx.userId}
      currentUserRole={ctx.role}
      dataSource={source}
      branding={branding}
      vehicles={sellableVehicles}
      staffMembers={staffOptions}
      initialAssignmentRules={rulesRes.rules}
      initialTeams={teamsRes.teams}
    />
  );
}
