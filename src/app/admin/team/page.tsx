import React from "react";
import { TeamManagementView } from "@/components/admin/TeamManagementView";
import { getGlobalStaffMembers } from "@/lib/team/team-store";

export const dynamic = "force-dynamic";

export default function AdminTeamPage() {
  const staffMembers = getGlobalStaffMembers();

  return <TeamManagementView initialMembers={staffMembers} />;
}
