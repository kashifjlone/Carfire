"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  getGlobalStaffMembers,
  addGlobalStaffMember,
  updateGlobalStaffMemberRole,
  updateGlobalStaffMemberStatus,
  removeGlobalStaffMember,
  updateGlobalStaffMemberCompensation,
} from "./team-store";
import type { StaffMember, StaffRole, StaffStatus } from "@/lib/types/team";
import { requireTenantRole } from "@/lib/auth/rbac";
import { createServiceRoleClient } from "@/lib/supabase/admin";

const InviteStaffSchema = z.object({
  dealershipId: z.string().default("11111111-1111-1111-1111-111111111111"),
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid work email address"),
  phone: z.string().regex(/^(\+?61|0)[2-478](?:[ -]?[0-9]){8}$/, "Please enter a valid Australian mobile or landline"),
  role: z.enum(["owner", "admin", "manager", "sales", "viewer"]),
  allBranches: z.boolean().default(true),
  branchIds: z.array(z.string()).optional(),
  temporaryPassword: z
    .string()
    .trim()
    .refine((val) => val.length === 0 || val.length >= 8, {
      message: "Initial password must be at least 8 characters",
    })
    .optional(),
});

export type InviteStaffInput = z.infer<typeof InviteStaffSchema>;

export interface TeamActionResult {
  success: boolean;
  message?: string;
  error?: string;
  member?: StaffMember;
}

function revalidateTeam() {
  try {
    revalidatePath("/admin/team");
  } catch {
    // Non-blocking outside request context
  }
}

export async function inviteStaffMemberAction(rawInput: unknown): Promise<TeamActionResult> {
  const parsed = InviteStaffSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid staff invitation input",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const normalizedEmail = data.email.toLowerCase().trim();
  const initialPassword = data.temporaryPassword?.trim() || "";
  const hasDirectPassword = initialPassword.length >= 8;
  const admin = createServiceRoleClient();

  if (admin && process.env.NODE_ENV !== "test") {
    try {
      let userId: string | null = null;

      if (hasDirectPassword) {
        // Instant-login staff creation with confirmed email & direct initial password
        const { data: createdRes, error: createErr } = await admin.auth.admin.createUser({
          email: normalizedEmail,
          password: initialPassword,
          email_confirm: true,
          user_metadata: { full_name: data.name, phone: data.phone },
        });

        if (createdRes?.user?.id) {
          userId = createdRes.user.id;
        } else if (createErr) {
          const { data: listRes } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
          const existingUser = listRes?.users?.find(
            (u) => u.email?.toLowerCase() === normalizedEmail
          );
          if (existingUser?.id) {
            userId = existingUser.id;
            await admin.auth.admin.updateUserById(existingUser.id, {
              password: initialPassword,
              email_confirm: true,
              user_metadata: { full_name: data.name, phone: data.phone },
            });
          } else {
            return { success: false, error: createErr.message };
          }
        }
      } else {
        // Email invite flow pointing to /auth/set-password
        let redirectTo: string | undefined;
        try {
          const headerStore = await headers();
          const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
          const proto = headerStore.get("x-forwarded-proto") || "https";
          if (host) redirectTo = `${proto}://${host}/auth/set-password`;
        } catch {
          // Ignore outside request context
        }

        const { data: inviteRes, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
          normalizedEmail,
          {
            data: { full_name: data.name, phone: data.phone },
            ...(redirectTo ? { redirectTo } : {}),
          }
        );

        if (inviteRes?.user?.id) {
          userId = inviteRes.user.id;
        } else if (inviteErr) {
          const { data: listRes } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
          const existingUser = listRes?.users?.find(
            (u) => u.email?.toLowerCase() === normalizedEmail
          );
          if (existingUser?.id) {
            userId = existingUser.id;
          } else {
            return { success: false, error: inviteErr.message };
          }
        }
      }

      if (!userId) {
        return { success: false, error: "Could not provision user account for invitation." };
      }

      const { data: existingMembership } = await admin
        .from("memberships")
        .select("user_id")
        .eq("dealership_id", data.dealershipId)
        .eq("user_id", userId)
        .maybeSingle();

      if (existingMembership) {
        return {
          success: false,
          error: `A team member with email ${normalizedEmail} already exists or has an active invitation.`,
        };
      }

      const membershipStatus: StaffStatus = hasDirectPassword ? "active" : "invited";
      const { error: memberErr } = await admin.from("memberships").insert({
        user_id: userId,
        dealership_id: data.dealershipId,
        role: data.role,
        status: membershipStatus,
        all_branches: data.allBranches,
      });

      if (memberErr) {
        return { success: false, error: memberErr.message };
      }

      if (!data.allBranches && Array.isArray(data.branchIds) && data.branchIds.length > 0) {
        await admin.from("membership_branch_access").insert(
          data.branchIds.map((branchId) => ({
            user_id: userId!,
            dealership_id: data.dealershipId,
            branch_id: branchId,
          }))
        );
      }

      const newMember: StaffMember = {
        id: userId,
        userId,
        name: data.name,
        email: normalizedEmail,
        phone: data.phone,
        role: data.role as StaffRole,
        status: membershipStatus,
        allBranches: data.allBranches,
        branches: [],
        joinedAt: new Date().toISOString().split("T")[0],
        lastActive: hasDirectPassword ? "Ready to Sign In" : "Invitation Pending",
        dealershipId: data.dealershipId,
      };

      revalidateTeam();
      return {
        success: true,
        message: hasDirectPassword
          ? `Account created for ${data.name} (${normalizedEmail}). They can sign in immediately at /login.`
          : `Invitation successfully sent to ${data.name} (${normalizedEmail}).`,
        member: newMember,
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to invite team member",
      };
    }
  }

  const currentMembers = getGlobalStaffMembers();
  if (currentMembers.some((m) => m.email.toLowerCase() === normalizedEmail)) {
    return {
      success: false,
      error: `A team member with email ${data.email} already exists or has an active invitation.`,
    };
  }

  const branches = data.allBranches
    ? [
      { branchId: "22222222-2222-2222-2222-222222222222", branchName: "Main Showroom (Granville)" },
      { branchId: "22222222-2222-2222-2222-222222222223", branchName: "Commercial Ute Yard (Parramatta)" },
    ]
    : [{ branchId: "22222222-2222-2222-2222-222222222222", branchName: "Main Showroom (Granville)" }];

  const newMember: StaffMember = {
    id: `staff-${Date.now()}`,
    userId: `usr-${Date.now().toString().slice(-4)}`,
    name: data.name,
    email: normalizedEmail,
    phone: data.phone,
    role: data.role as StaffRole,
    status: "invited",
    allBranches: data.allBranches,
    branches,
    joinedAt: new Date().toISOString().split("T")[0],
    lastActive: "Invitation Pending",
    dealershipId: data.dealershipId,
  };

  addGlobalStaffMember(newMember);
  revalidateTeam();

  return {
    success: true,
    message: `Invitation successfully sent to ${data.name} (${data.email}).`,
    member: newMember,
  };
}

export async function updateStaffRoleAction(params: {
  memberId: string;
  newRole: StaffRole;
}): Promise<TeamActionResult> {
  const { memberId, newRole } = params;
  const rbac = await requireTenantRole(["owner", "admin"]);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: rows } = await admin
      .from("memberships")
      .select("user_id, role")
      .eq("dealership_id", rbac.context.dealershipId);

    const target = rows?.find((r) => r.user_id === memberId);
    if (!target) {
      return { success: false, error: "Staff member not found." };
    }

    if (target.role === "owner" && newRole !== "owner") {
      const ownerCount = rows?.filter((r) => r.role === "owner").length || 0;
      if (ownerCount <= 1) {
        return {
          success: false,
          error: "Cannot change the role of the sole Dealership Owner. Assign another Owner first.",
        };
      }
    }

    const { error } = await admin
      .from("memberships")
      .update({ role: newRole })
      .eq("dealership_id", rbac.context.dealershipId)
      .eq("user_id", memberId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidateTeam();
    return {
      success: true,
      message: `Staff role updated to ${newRole.toUpperCase()}.`,
    };
  }

  const members = getGlobalStaffMembers();
  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return { success: false, error: "Staff member not found." };
  }

  if (target.role === "owner" && newRole !== "owner") {
    const ownerCount = members.filter((m) => m.role === "owner").length;
    if (ownerCount <= 1) {
      return {
        success: false,
        error: "Cannot change the role of the sole Dealership Owner. Assign another Owner first.",
      };
    }
  }

  updateGlobalStaffMemberRole(memberId, newRole);
  revalidateTeam();

  return {
    success: true,
    message: `${target.name}'s role updated to ${newRole.toUpperCase()}.`,
  };
}

export async function toggleStaffStatusAction(params: {
  memberId: string;
  status: StaffStatus;
}): Promise<TeamActionResult> {
  const { memberId, status } = params;
  const rbac = await requireTenantRole(["owner", "admin"]);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: target } = await admin
      .from("memberships")
      .select("user_id, role")
      .eq("dealership_id", rbac.context.dealershipId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (!target) {
      return { success: false, error: "Staff member not found." };
    }
    if (target.role === "owner" && status === "suspended") {
      return {
        success: false,
        error: "The primary Dealership Owner cannot be suspended.",
      };
    }

    const { error } = await admin
      .from("memberships")
      .update({ status })
      .eq("dealership_id", rbac.context.dealershipId)
      .eq("user_id", memberId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidateTeam();
    return {
      success: true,
      message: `Staff member is now ${status}.`,
    };
  }

  const members = getGlobalStaffMembers();
  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return { success: false, error: "Staff member not found." };
  }

  if (target.role === "owner" && status === "suspended") {
    return {
      success: false,
      error: "The primary Dealership Owner cannot be suspended.",
    };
  }

  updateGlobalStaffMemberStatus(memberId, status);
  revalidateTeam();

  return {
    success: true,
    message: `${target.name} is now ${status}.`,
  };
}

export async function removeStaffMemberAction(params: {
  memberId: string;
}): Promise<TeamActionResult> {
  const { memberId } = params;
  const rbac = await requireTenantRole(["owner", "admin"]);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: target } = await admin
      .from("memberships")
      .select("user_id, role")
      .eq("dealership_id", rbac.context.dealershipId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (!target) {
      return { success: false, error: "Staff member not found." };
    }
    if (target.role === "owner") {
      return {
        success: false,
        error: "The Dealership Owner cannot be deleted.",
      };
    }

    const { error } = await admin
      .from("memberships")
      .delete()
      .eq("dealership_id", rbac.context.dealershipId)
      .eq("user_id", memberId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidateTeam();
    return {
      success: true,
      message: "Staff member has been removed from the dealership staff list.",
    };
  }

  const members = getGlobalStaffMembers();
  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return { success: false, error: "Staff member not found." };
  }

  if (target.role === "owner") {
    return {
      success: false,
      error: "The Dealership Owner cannot be deleted.",
    };
  }

  removeGlobalStaffMember(memberId);
  revalidateTeam();

  return {
    success: true,
    message: `${target.name} has been removed from the dealership staff list.`,
  };
}

const UpdateStaffCompensationSchema = z.object({
  memberId: z.string().min(1),
  maxDiscountCents: z.number().int().min(0).max(5_000_000),
  maxDiscountPct: z.number().min(0).max(50),
  commissionRateBps: z.number().int().min(0).max(5000),
  monthlySalaryCents: z.number().int().min(0).max(10_000_000),
});

export async function updateStaffCompensationAction(
  rawInput: unknown
): Promise<TeamActionResult> {
  const parsed = UpdateStaffCompensationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid compensation or discount cap values",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin"]);
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { error } = await admin
      .from("memberships")
      .update({
        max_discount_cents: data.maxDiscountCents,
        max_discount_pct: data.maxDiscountPct,
        commission_rate_bps: data.commissionRateBps,
        monthly_salary_cents: data.monthlySalaryCents,
      })
      .eq("dealership_id", rbac.context.dealershipId)
      .eq("user_id", data.memberId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidateTeam();
    return {
      success: true,
      message: "Staff discount cap & compensation updated.",
    };
  }

  const updated = updateGlobalStaffMemberCompensation(data.memberId, {
    maxDiscountCents: data.maxDiscountCents,
    maxDiscountPct: data.maxDiscountPct,
    commissionRateBps: data.commissionRateBps,
    monthlySalaryCents: data.monthlySalaryCents,
  });
  if (!updated) {
    return { success: false, error: "Staff member not found." };
  }

  revalidateTeam();
  return {
    success: true,
    message: "Staff discount cap & compensation updated.",
  };
}
