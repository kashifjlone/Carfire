import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { getDealershipEntitlements } from "@/lib/billing/entitlements";
import { fetchDealershipBranchesAction } from "@/lib/branches/actions";
import { BranchesManagementView } from "@/components/admin/BranchesManagementView";

export const dynamic = "force-dynamic";

export default async function AdminBranchesPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [branches, entitlements] = await Promise.all([
    fetchDealershipBranchesAction(ctx.dealershipId),
    getDealershipEntitlements(ctx.dealershipId),
  ]);

  return (
    <BranchesManagementView
      initialBranches={branches}
      dealershipId={ctx.dealershipId}
      planName={entitlements.planName}
      multiBranchEnabled={entitlements.features.multi_branch}
      maxBranches={entitlements.maxBranches}
    />
  );
}
