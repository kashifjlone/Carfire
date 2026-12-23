import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getActiveSupportView } from "@/lib/super-admin/auth";
import { getVerifiedSupabaseUser, requestCache } from "@/lib/perf/request-cache";
import type { StaffRole } from "@/lib/types/team";

export interface AuthenticatedTenantContext {
  userId: string;
  userEmail?: string;
  userName?: string;
  dealershipId: string;
  branchId: string;
  dealershipName: string;
  dealershipSlug?: string;
  primaryDomain?: string | null;
  role: StaffRole;
  isAuthenticated: boolean;
  isSupportView?: boolean;
  source: "supabase" | "demo";
}

const DEMO_TENANT_CONTEXT: AuthenticatedTenantContext = {
  userId: "demo-owner",
  userEmail: "demo@southernauto.com.au",
  userName: "Demo Owner",
  dealershipId: "11111111-1111-1111-1111-111111111111",
  branchId: "22222222-2222-2222-2222-222222222222",
  dealershipName: "Southern Auto Group",
  dealershipSlug: "southern-auto-group",
  primaryDomain: null,
  role: "owner",
  isAuthenticated: false,
  source: "demo",
};

/**
 * Derives the active dealership & branch context from the verified Supabase Auth session.
 * Never trusts client-supplied dealership_id or role claims (AGENTS.md Rule 2).
 * Auto-activates "invited" staff memberships on their first verified login.
 */
const resolveAuthenticatedTenantContext = requestCache(
  async (): Promise<AuthenticatedTenantContext> => {
  const supportView = await getActiveSupportView();
  if (supportView) {
    const admin = createServiceRoleClient();
    let branchId = DEMO_TENANT_CONTEXT.branchId;
    let dealershipName = supportView.dealershipName;
    let dealershipSlug = DEMO_TENANT_CONTEXT.dealershipSlug;
    let primaryDomain: string | null = null;

    if (admin && process.env.NODE_ENV !== "test") {
      const [{ data: dealer }, { data: branch }] = await Promise.all([
        admin
          .from("dealerships")
          .select("name, slug, primary_domain")
          .eq("id", supportView.dealershipId)
          .maybeSingle(),
        admin
          .from("branches")
          .select("id")
          .eq("dealership_id", supportView.dealershipId)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);
      if (dealer?.name) dealershipName = dealer.name;
      if (dealer?.slug) dealershipSlug = dealer.slug;
      if (dealer?.primary_domain) primaryDomain = dealer.primary_domain;
      if (branch?.id) branchId = branch.id;
    }

    return {
      userId: "super-admin-support-view",
      userEmail: "support-view@carfire.com.au",
      userName: "Super Admin (Read-Only)",
      dealershipId: supportView.dealershipId,
      branchId,
      dealershipName,
      dealershipSlug,
      primaryDomain,
      role: "viewer",
      isAuthenticated: true,
      isSupportView: true,
      source: admin ? "supabase" : "demo",
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  if (!url || url.includes("mock-project")) {
    return DEMO_TENANT_CONTEXT;
  }

  try {
    const user = await getVerifiedSupabaseUser();

    if (!user) {
      return DEMO_TENANT_CONTEXT;
    }

    const admin = createServiceRoleClient();
    if (!admin) {
      return DEMO_TENANT_CONTEXT;
    }

    // Look for active OR newly-invited membership for this verified user
    const { data: memberships } = await admin
      .from("memberships")
      .select("dealership_id, role, status")
      .eq("user_id", user.id)
      .in("status", ["active", "invited"])
      .limit(5);

    const membership =
      memberships?.find((m) => m.status === "active") || memberships?.[0] || null;

    if (!membership?.dealership_id) {
      return {
        ...DEMO_TENANT_CONTEXT,
        userId: user.id,
        userEmail: user.email || undefined,
        userName:
          (user.user_metadata?.full_name as string | undefined) ||
          user.email?.split("@")[0] ||
          "User",
        isAuthenticated: false,
        source: "supabase",
      };
    }

    // Auto-activate invited staff member on first verified sign-in
    if (membership.status === "invited") {
      await admin
        .from("memberships")
        .update({ status: "active" })
        .eq("user_id", user.id)
        .eq("dealership_id", membership.dealership_id);
    }

    const [{ data: dealership }, { data: branch }] = await Promise.all([
      admin
        .from("dealerships")
        .select("name, slug, primary_domain")
        .eq("id", membership.dealership_id)
        .maybeSingle(),
      admin
        .from("branches")
        .select("id")
        .eq("dealership_id", membership.dealership_id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

    const displayName =
      (user.user_metadata?.full_name as string | undefined)?.trim() ||
      user.email?.split("@")[0] ||
      "Staff Member";

    return {
      userId: user.id,
      userEmail: user.email || undefined,
      userName: displayName,
      dealershipId: membership.dealership_id,
      branchId: branch?.id || DEMO_TENANT_CONTEXT.branchId,
      dealershipName: dealership?.name || "Dealership Workspace",
      dealershipSlug: dealership?.slug || DEMO_TENANT_CONTEXT.dealershipSlug,
      primaryDomain: dealership?.primary_domain || null,
      role: (membership.role as StaffRole) || "owner",
      isAuthenticated: true,
      source: "supabase",
    };
  } catch {
    return DEMO_TENANT_CONTEXT;
  }
});

export async function getAuthenticatedTenantContext(): Promise<AuthenticatedTenantContext> {
  return resolveAuthenticatedTenantContext();
}
