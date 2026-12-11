import { describe, expect, it } from "vitest";
import { computeBranchScope } from "@/lib/branches/scope";
import type { DealershipBranch } from "@/lib/branches/branch-store";

const BRANCHES: DealershipBranch[] = [
  {
    id: "b1",
    dealershipId: "d1",
    name: "Granville Main",
    address: "184 Parramatta Rd",
    suburb: "Granville",
    state: "NSW",
    postcode: "2142",
    phone: "02 9876 5432",
    licenceNumber: "MD #1",
    isActive: true,
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "b2",
    dealershipId: "d1",
    name: "Parramatta Utes",
    address: "88 Church St",
    suburb: "Parramatta",
    state: "NSW",
    postcode: "2150",
    phone: "02 9876 5499",
    licenceNumber: "MD #2",
    isActive: true,
    createdAt: "2026-01-02T00:00:00Z",
  },
];

describe("Server-Side Branch Scope Enforcement", () => {
  it("allows owners and admins to view all branches or switch to any active branch", () => {
    const allView = computeBranchScope({
      role: "owner",
      allBranchesAccess: true,
      assignedBranchIds: [],
      activeBranches: BRANCHES,
      requestedBranchId: "all",
    });
    expect(allView.canViewAllBranches).toBe(true);
    expect(allView.effectiveBranchId).toBe("all");
    expect(allView.visibleBranches).toHaveLength(2);

    const switched = computeBranchScope({
      role: "admin",
      allBranchesAccess: true,
      assignedBranchIds: [],
      activeBranches: BRANCHES,
      requestedBranchId: "b2",
    });
    expect(switched.effectiveBranchId).toBe("b2");
    expect(switched.activeBranch?.name).toBe("Parramatta Utes");
  });

  it("blocks restricted staff from viewing 'all' or tampering with an unassigned branch cookie", () => {
    const restrictedAllAttempt = computeBranchScope({
      role: "sales",
      allBranchesAccess: false,
      assignedBranchIds: ["b2"],
      activeBranches: BRANCHES,
      requestedBranchId: "all",
    });
    expect(restrictedAllAttempt.canViewAllBranches).toBe(false);
    expect(restrictedAllAttempt.effectiveBranchId).toBe("b2");
    expect(restrictedAllAttempt.visibleBranches).toHaveLength(1);

    const tamperedBranchAttempt = computeBranchScope({
      role: "manager",
      allBranchesAccess: false,
      assignedBranchIds: ["b2"],
      activeBranches: BRANCHES,
      requestedBranchId: "b1", // unassigned!
    });
    expect(tamperedBranchAttempt.effectiveBranchId).toBe("b2");
    expect(tamperedBranchAttempt.activeBranch?.id).toBe("b2");
  });
});
