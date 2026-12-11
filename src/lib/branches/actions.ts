"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import {
  evaluateBranchQuota,
  getDealershipEntitlements,
} from "@/lib/billing/entitlements";
import {
  ACTIVE_BRANCH_COOKIE,
  addGlobalBranch,
  getGlobalBranches,
  updateGlobalBranch,
  type DealershipBranch,
} from "./branch-store";

const BranchSchema = z.object({
  dealershipId: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Branch name must be at least 2 characters").max(80),
  address: z.string().trim().min(3, "Street address is required").max(160),
  suburb: z.string().trim().min(2, "Suburb is required").max(80),
  state: z.enum(["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"]),
  postcode: z.string().trim().regex(/^\d{4}$/, "Australian postcode must be 4 digits"),
  phone: z.string().trim().min(8, "Valid phone number required").max(25),
  licenceNumber: z.string().trim().min(2, "Licence number required").max(50),
});

function mapBranchRow(r: Record<string, unknown>): DealershipBranch {
  return {
    id: String(r.id),
    dealershipId: String(r.dealership_id),
    name: String(r.name),
    address: String(r.address || ""),
    suburb: String(r.suburb || ""),
    state: (r.state as DealershipBranch["state"]) || "NSW",
    postcode: String(r.postcode || ""),
    phone: String(r.phone || ""),
    licenceNumber: String(r.licence_number || ""),
    isActive: r.is_active === false ? false : true,
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

export async function fetchDealershipBranchesAction(
  dealershipId: string
): Promise<DealershipBranch[]> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("branches")
        .select("*")
        .eq("dealership_id", dealershipId)
        .order("created_at", { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map((r) => mapBranchRow(r as Record<string, unknown>));
      }
    } catch {
      // Fallback to store
    }
  }
  return getGlobalBranches(dealershipId);
}

export async function createBranchAction(rawInput: unknown): Promise<{
  success: boolean;
  branch?: DealershipBranch;
  error?: string;
}> {
  const parsed = BranchSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid branch details",
    };
  }

  const rbac = await requireTenantRole(["owner", "admin"], parsed.data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const dealershipId = rbac.context.dealershipId;
  const [entitlements, existing] = await Promise.all([
    getDealershipEntitlements(dealershipId),
    fetchDealershipBranchesAction(dealershipId),
  ]);

  const activeCount = existing.filter((b) => b.isActive).length;
  const quota = evaluateBranchQuota({
    planId: entitlements.planId,
    multiBranchEnabled: entitlements.features.multi_branch,
    currentActiveBranchesCount: activeCount,
    customMaxBranches: entitlements.maxBranches,
  });

  if (!quota.allowed) {
    return { success: false, error: quota.error };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: inserted, error } = await admin
      .from("branches")
      .insert({
        dealership_id: dealershipId,
        name: parsed.data.name,
        address: parsed.data.address,
        suburb: parsed.data.suburb,
        state: parsed.data.state,
        postcode: parsed.data.postcode,
        phone: parsed.data.phone,
        licence_number: parsed.data.licenceNumber,
        is_active: true,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return { success: false, error: error?.message || "Failed to create branch" };
    }

    try {
      revalidatePath("/admin/branches");
      revalidatePath("/admin");
    } catch {
      // ignore
    }

    return { success: true, branch: mapBranchRow(inserted as Record<string, unknown>) };
  }

  const created: DealershipBranch = {
    id: `branch-${Date.now()}`,
    dealershipId,
    name: parsed.data.name,
    address: parsed.data.address,
    suburb: parsed.data.suburb,
    state: parsed.data.state,
    postcode: parsed.data.postcode,
    phone: parsed.data.phone,
    licenceNumber: parsed.data.licenceNumber,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  addGlobalBranch(created);
  return { success: true, branch: created };
}

export async function updateBranchAction(
  branchId: string,
  rawInput: unknown
): Promise<{ success: boolean; error?: string }> {
  const parsed = BranchSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid branch details",
    };
  }

  const rbac = await requireTenantRole(["owner", "admin"], parsed.data.dealershipId);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const dealershipId = rbac.context.dealershipId;
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { error } = await admin
      .from("branches")
      .update({
        name: parsed.data.name,
        address: parsed.data.address,
        suburb: parsed.data.suburb,
        state: parsed.data.state,
        postcode: parsed.data.postcode,
        phone: parsed.data.phone,
        licence_number: parsed.data.licenceNumber,
      })
      .eq("id", branchId)
      .eq("dealership_id", dealershipId);

    if (error) {
      return { success: false, error: error.message };
    }

    try {
      revalidatePath("/admin/branches");
      revalidatePath("/admin");
    } catch {
      // ignore
    }
    return { success: true };
  }

  const ok = updateGlobalBranch(branchId, dealershipId, {
    name: parsed.data.name,
    address: parsed.data.address,
    suburb: parsed.data.suburb,
    state: parsed.data.state,
    postcode: parsed.data.postcode,
    phone: parsed.data.phone,
    licenceNumber: parsed.data.licenceNumber,
  });
  return ok ? { success: true } : { success: false, error: "Branch not found." };
}

export async function toggleBranchActiveAction(params: {
  branchId: string;
  isActive: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin"]);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const dealershipId = rbac.context.dealershipId;
  const branches = await fetchDealershipBranchesAction(dealershipId);
  const activeBranches = branches.filter((b) => b.isActive);

  if (!params.isActive && activeBranches.length <= 1 && activeBranches[0]?.id === params.branchId) {
    return {
      success: false,
      error: "At least one dealership branch must remain active.",
    };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { error } = await admin
      .from("branches")
      .update({ is_active: params.isActive })
      .eq("id", params.branchId)
      .eq("dealership_id", dealershipId);

    if (error) {
      return { success: false, error: error.message };
    }

    try {
      revalidatePath("/admin/branches");
      revalidatePath("/admin");
    } catch {
      // ignore
    }
    return { success: true };
  }

  const ok = updateGlobalBranch(params.branchId, dealershipId, { isActive: params.isActive });
  return ok ? { success: true } : { success: false, error: "Branch not found." };
}

export async function setActiveBranchCookieAction(branchIdOrAll: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BRANCH_COOKIE, branchIdOrAll || "all", {
    path: "/admin",
    maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
  });
  try {
    revalidatePath("/admin");
  } catch {
    // ignore
  }
}
