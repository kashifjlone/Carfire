"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  getGlobalStaffMembers,
  addGlobalStaffMember,
  updateGlobalStaffMemberRole,
  updateGlobalStaffMemberStatus,
  removeGlobalStaffMember,
} from "./team-store";
import type { StaffMember, StaffRole, StaffStatus } from "@/lib/types/team";
import { requireTenantRole } from "@/lib/auth/rbac";

const InviteStaffSchema = z.object({
  dealershipId: z.string().default("11111111-1111-1111-1111-111111111111"),
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid work email address"),
  phone: z.string().regex(/^(\+?61|0)[2-478](?:[ -]?[0-9]){8}$/, "Please enter a valid Australian mobile or landline"),
  role: z.enum(["owner", "admin", "manager", "sales", "viewer"]),
  allBranches: z.boolean().default(true),
  branchIds: z.array(z.string()).optional(),
});

export type InviteStaffInput = z.infer<typeof InviteStaffSchema>;

export interface TeamActionResult {
  success: boolean;
  message?: string;
  error?: string;
  member?: StaffMember;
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
  const currentMembers = getGlobalStaffMembers();

  // Prevent duplicate email invitations
  if (currentMembers.some((m) => m.email.toLowerCase() === data.email.toLowerCase())) {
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
    : [
        { branchId: "22222222-2222-2222-2222-222222222222", branchName: "Main Showroom (Granville)" },
      ];

  const newMember: StaffMember = {
    id: `staff-${Date.now()}`,
    userId: `usr-${Date.now().toString().slice(-4)}`,
    name: data.name,
    email: data.email.toLowerCase().trim(),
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

  try {
    revalidatePath("/admin/team");
  } catch {}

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
  const members = getGlobalStaffMembers();
  const target = members.find((m) => m.id === memberId);

  if (!target) {
    return { success: false, error: "Staff member not found." };
  }

  // Guard: Cannot demote the last remaining owner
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

  try {
    revalidatePath("/admin/team");
  } catch {}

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

  try {
    revalidatePath("/admin/team");
  } catch {}

  return {
    success: true,
    message: `${target.name} is now ${status}.`,
  };
}

export async function removeStaffMemberAction(params: {
  memberId: string;
}): Promise<TeamActionResult> {
  const { memberId } = params;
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

  try {
    revalidatePath("/admin/team");
  } catch {}

  return {
    success: true,
    message: `${target.name} has been removed from the dealership staff list.`,
  };
}
