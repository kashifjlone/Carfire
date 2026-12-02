import React from "react";
import { TeamManagementView } from "@/components/admin/TeamManagementView";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantTeamMembers } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const ctx = await getAuthenticatedTenantContext();
  const staffMembers = await fetchTenantTeamMembers(ctx.dealershipId);

  return <TeamManagementView initialMembers={staffMembers} />;
}
