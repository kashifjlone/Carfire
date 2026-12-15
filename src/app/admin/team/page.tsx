import React from "react";
import { TeamManagementView } from "@/components/admin/TeamManagementView";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantTeamMembers } from "@/lib/supabase/queries";
import { fetchDealershipBranchesAction } from "@/lib/branches/actions";

export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [staffMembers, branches] = await Promise.all([
    fetchTenantTeamMembers(ctx.dealershipId),
    fetchDealershipBranchesAction(ctx.dealershipId),
  ]);

  return (
    <TeamManagementView
      initialMembers={staffMembers}
      dealershipId={ctx.dealershipId}
      branches={branches.filter((b) => b.isActive)}
    />
  );
}
