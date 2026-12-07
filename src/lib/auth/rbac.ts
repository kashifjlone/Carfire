import { getAuthenticatedTenantContext, type AuthenticatedTenantContext } from "./tenant-context";
import type { StaffRole } from "@/lib/types/team";

export interface RbacCheckResult {
  authorized: boolean;
  context?: AuthenticatedTenantContext;
  error?: string;
}

/**
 * Pure RBAC & tenant-isolation check (testable without Next.js request context).
 * Enforces MASTER_SPEC §3.2 Permission Matrix & AGENTS.md Rule 2.
 */
export function evaluateTenantRbac(params: {
  context: AuthenticatedTenantContext;
  allowedRoles: StaffRole[];
  requestedDealershipId?: string;
}): RbacCheckResult {
  const { context, allowedRoles, requestedDealershipId } = params;

  if (context.isSupportView) {
    return {
      authorized: false,
      error: "Read-only Support View active: mutations are disabled (ADR-40).",
    };
  }

  // Prevent client-supplied tenant ID spoofing for authenticated sessions
  if (
    context.isAuthenticated &&
    requestedDealershipId &&
    requestedDealershipId !== context.dealershipId
  ) {
    return {
      authorized: false,
      error: "Cross-tenant access denied: dealership_id mismatch.",
    };
  }

  if (!allowedRoles.includes(context.role)) {
    return {
      authorized: false,
      error: `Forbidden: role '${context.role}' lacks permission for this action.`,
    };
  }

  return { authorized: true, context };
}

/**
 * Server DAL guard: derives tenant context from verified session and enforces RBAC.
 */
export async function requireTenantRole(
  allowedRoles: StaffRole[],
  requestedDealershipId?: string
): Promise<RbacCheckResult> {
  const context = await getAuthenticatedTenantContext();
  return evaluateTenantRbac({ context, allowedRoles, requestedDealershipId });
}
