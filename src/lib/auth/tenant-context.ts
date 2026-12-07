import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getActiveSupportView } from "@/lib/super-admin/auth";
import type { StaffRole } from "@/lib/types/team";

export interface AuthenticatedTenantContext {
  userId: string;
  dealershipId: string;
  branchId: string;
  dealershipName: string;
  role: StaffRole;
  isAuthenticated: boolean;
  isSupportView?: boolean;
  source: "supabase" | "demo";
}

const DEMO_TENANT_CONTEXT: AuthenticatedTenantContext = {
  userId: "demo-owner",
  dealershipId: "11111111-1111-1111-1111-111111111111",
  branchId: "22222222-2222-2222-2222-222222222222",
  dealershipName: "Peninsula Motor Group",
  role: "owner",
  isAuthenticated: false,
  source: "demo",
};

/**
 * Derives the active dealership & branch context from the verified Supabase Auth session.
 * Never trusts client-supplied dealership_id or role claims (AGENTS.md Rule 2).
 * Falls back to the seeded demo tenant when no real user session is present.
 */
export async function getAuthenticatedTenantContext(): Promise<AuthenticatedTenantContext> {
  const supportView = await getActiveSupportView();
  if (supportView) {
    const admin = createServiceRoleClient();
    let branchId = DEMO_TENANT_CONTEXT.branchId;
    let dealershipName = supportView.dealershipName;

    if (admin && process.env.NODE_ENV !== "test") {
      const [{ data: dealer }, { data: branch }] = await Promise.all([
        admin.from("dealerships").select("name").eq("id", supportView.dealershipId).maybeSingle(),
        admin
          .from("branches")
          .select("id")
          .eq("dealership_id", supportView.dealershipId)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);
      if (dealer?.name) dealershipName = dealer.name;
      if (branch?.id) branchId = branch.id;
    }

    return {
      userId: "super-admin-support-view",
      dealershipId: supportView.dealershipId,
      branchId,
      dealershipName,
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
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return DEMO_TENANT_CONTEXT;
    }

    const admin = createServiceRoleClient();
    if (!admin) {
      return DEMO_TENANT_CONTEXT;
    }

    const { data: membership } = await admin
      .from("memberships")
      .select("dealership_id, role")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();

    if (!membership?.dealership_id) {
      return DEMO_TENANT_CONTEXT;
    }

    const [{ data: dealership }, { data: branch }] = await Promise.all([
      admin
        .from("dealerships")
        .select("name")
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

    return {
      userId: user.id,
      dealershipId: membership.dealership_id,
      branchId: branch?.id || DEMO_TENANT_CONTEXT.branchId,
      dealershipName: dealership?.name || "Dealership Workspace",
      role: (membership.role as StaffRole) || "owner",
      isAuthenticated: true,
      source: "supabase",
    };
  } catch {
    return DEMO_TENANT_CONTEXT;
  }
}
