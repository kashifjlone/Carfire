import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getGlobalStaffMembers } from "@/lib/team/team-store";
import { requestCache } from "@/lib/perf/request-cache";
import type { StaffRole } from "@/lib/types/team";
import { ACTIVE_BRANCH_COOKIE, type DealershipBranch } from "./branch-store";
import { fetchDealershipBranchesAction } from "./actions";

export interface BranchScopeResult {
  canViewAllBranches: boolean;
  allowedBranchIds: string[];
  effectiveBranchId: string; // "all" or a specific branch UUID
  activeBranch: DealershipBranch | null;
  visibleBranches: DealershipBranch[];
}

/**
 * Pure branch-scope resolver (never trusts caller/cookie branch IDs outside allowedBranchIds).
 * Mirrors New-lab-fresh `inventory_scope` + `AGENTS.md` Rule 2 (`private.can_access_branch()`).
 */
export function computeBranchScope(params: {
  role: StaffRole;
  allBranchesAccess: boolean;
  assignedBranchIds: string[];
  activeBranches: DealershipBranch[];
  requestedBranchId?: string | null;
}): BranchScopeResult {
  const canViewAllBranches =
    params.role === "owner" || params.role === "admin" || params.allBranchesAccess;

  const activeIds = new Set(params.activeBranches.map((b) => b.id));
  const allowedBranchIds = canViewAllBranches
    ? params.activeBranches.map((b) => b.id)
    : params.assignedBranchIds.filter((id) => activeIds.has(id));

  const visibleBranches = params.activeBranches.filter((b) =>
    allowedBranchIds.includes(b.id)
  );

  const req = params.requestedBranchId?.trim() || "";

  if (canViewAllBranches) {
    if (!req || req === "all") {
      return {
        canViewAllBranches: true,
        allowedBranchIds,
        effectiveBranchId: "all",
        activeBranch: null,
        visibleBranches,
      };
    }
    const matched = visibleBranches.find((b) => b.id === req) || null;
    return {
      canViewAllBranches: true,
      allowedBranchIds,
      effectiveBranchId: matched ? matched.id : "all",
      activeBranch: matched,
      visibleBranches,
    };
  }

  // Restricted staff: NEVER allow "all" or an unauthorized branch cookie
  const matchedRestricted =
    visibleBranches.find((b) => b.id === req) || visibleBranches[0] || null;

  return {
    canViewAllBranches: false,
    allowedBranchIds,
    effectiveBranchId: matchedRestricted ? matchedRestricted.id : "none",
    activeBranch: matchedRestricted,
    visibleBranches,
  };
}

const resolveEffectiveBranchScope = requestCache(
  async (
    userId: string,
    dealershipId: string,
    role: StaffRole
  ): Promise<BranchScopeResult> => {
    const [branches, cookieStore] = await Promise.all([
      fetchDealershipBranchesAction(dealershipId),
      cookies(),
    ]);
    const activeBranches = branches.filter((b) => b.isActive);
    const requestedBranchId = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value || "all";

    let allBranchesAccess = role === "owner" || role === "admin";
    let assignedBranchIds: string[] = [];

    const admin = createServiceRoleClient();
    if (admin && process.env.NODE_ENV !== "test" && userId !== "demo-owner") {
      try {
        const [{ data: membership }, { data: accessRows }] = await Promise.all([
          admin
            .from("memberships")
            .select("all_branches")
            .eq("dealership_id", dealershipId)
            .eq("user_id", userId)
            .maybeSingle(),
          admin
            .from("membership_branch_access")
            .select("branch_id")
            .eq("dealership_id", dealershipId)
            .eq("user_id", userId),
        ]);

        if (membership && typeof membership.all_branches === "boolean") {
          allBranchesAccess = membership.all_branches;
        }
        if (accessRows) {
          assignedBranchIds = accessRows.map((r: { branch_id: string }) => String(r.branch_id));
        }
      } catch {
        // Fallback safely
      }
    } else {
      const member = getGlobalStaffMembers().find(
        (m) => m.userId === userId && m.dealershipId === dealershipId
      );
      if (member) {
        allBranchesAccess = member.allBranches;
        assignedBranchIds = member.branches.map((b) => b.branchId);
      }
    }

    return computeBranchScope({
      role,
      allBranchesAccess,
      assignedBranchIds,
      activeBranches,
      requestedBranchId,
    });
  }
);

export async function getEffectiveBranchScope(params: {
  userId: string;
  dealershipId: string;
  role: StaffRole;
}): Promise<BranchScopeResult> {
  return resolveEffectiveBranchScope(params.userId, params.dealershipId, params.role);
}
