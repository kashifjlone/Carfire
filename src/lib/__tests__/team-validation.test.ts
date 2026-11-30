import { describe, it, expect, beforeEach } from "vitest";
import {
  inviteStaffMemberAction,
  updateStaffRoleAction,
  toggleStaffStatusAction,
  removeStaffMemberAction,
} from "@/lib/team/actions";
import { getGlobalStaffMembers } from "@/lib/team/team-store";

describe("Multi-Branch Team & Staff RBAC Engine", () => {
  it("rejects staff invitation with invalid Australian phone number", async () => {
    const res = await inviteStaffMemberAction({
      name: "Marcus Aurelius",
      email: "marcus@dealership.com.au",
      phone: "123456", // invalid
      role: "sales",
      allBranches: true,
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("Australian mobile or landline");
  });

  it("rejects staff invitation with invalid work email format", async () => {
    const res = await inviteStaffMemberAction({
      name: "Marcus Aurelius",
      email: "not-an-email",
      phone: "0412 345 678",
      role: "sales",
      allBranches: true,
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("valid work email address");
  });

  it("prevents demoting the sole dealership owner", async () => {
    const members = getGlobalStaffMembers();
    const owner = members.find((m) => m.role === "owner");
    expect(owner).toBeDefined();

    const res = await updateStaffRoleAction({
      memberId: owner!.id,
      newRole: "sales",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("sole Dealership Owner");
  });

  it("prevents suspending the sole dealership owner", async () => {
    const members = getGlobalStaffMembers();
    const owner = members.find((m) => m.role === "owner");
    expect(owner).toBeDefined();

    const res = await toggleStaffStatusAction({
      memberId: owner!.id,
      status: "suspended",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("cannot be suspended");
  });

  it("invites new staff member and registers branch permissions", async () => {
    const testEmail = `consultant.${Date.now()}@peninsulamotors.com.au`;
    const res = await inviteStaffMemberAction({
      name: "Oliver Smith",
      email: testEmail,
      phone: "0412 999 888",
      role: "sales",
      allBranches: false,
      branchIds: ["22222222-2222-2222-2222-222222222222"],
    });

    expect(res.success).toBe(true);
    expect(res.member?.name).toBe("Oliver Smith");
    expect(res.member?.role).toBe("sales");
    expect(res.member?.status).toBe("invited");
    expect(res.member?.allBranches).toBe(false);

    // Verify duplicate email is prevented
    const dupRes = await inviteStaffMemberAction({
      name: "Oliver Clone",
      email: testEmail,
      phone: "0412 999 888",
      role: "manager",
      allBranches: true,
    });
    expect(dupRes.success).toBe(false);
    expect(dupRes.error).toContain("already exists");
  });
});
