import { describe, expect, it } from "vitest";
import { evaluateBranchQuota } from "@/lib/billing/entitlements";
import {
  createBranchAction,
  toggleBranchActiveAction,
  updateBranchAction,
} from "@/lib/branches/actions";

describe("Subscription-Gated Multi-Branch Quotas", () => {
  it("blocks extra branches when multi_branch is disabled on Starter", () => {
    const starterBlocked = evaluateBranchQuota({
      planId: "plan_starter",
      multiBranchEnabled: false,
      currentActiveBranchesCount: 1,
    });
    expect(starterBlocked.allowed).toBe(false);
    expect(starterBlocked.maxBranches).toBe(1);
    expect(starterBlocked.error).toContain("locked");
  });

  it("enforces Growth (3) and Scale (25) branch quotas plus custom overrides", () => {
    const growthAllowed = evaluateBranchQuota({
      planId: "plan_growth",
      multiBranchEnabled: true,
      currentActiveBranchesCount: 2,
    });
    expect(growthAllowed.allowed).toBe(true);
    expect(growthAllowed.maxBranches).toBe(3);

    const growthFull = evaluateBranchQuota({
      planId: "plan_growth",
      multiBranchEnabled: true,
      currentActiveBranchesCount: 3,
    });
    expect(growthFull.allowed).toBe(false);

    const customOverride = evaluateBranchQuota({
      planId: "plan_growth",
      multiBranchEnabled: true,
      currentActiveBranchesCount: 4,
      customMaxBranches: 5,
    });
    expect(customOverride.allowed).toBe(true);
    expect(customOverride.maxBranches).toBe(5);
  });

  it("blocks branch creation in test mode when Starter default (1 branch max) is already reached", async () => {
    const res = await createBranchAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      name: "Liverpool Budget Yard",
      address: "55 Hume Hwy",
      suburb: "Liverpool",
      state: "NSW",
      postcode: "2170",
      phone: "02 9876 5511",
      licenceNumber: "MD #089200",
    });

    // In test mode getDealershipEntitlements defaults to plan_starter (multi_branch=false, maxBranches=1)
    expect(res.success).toBe(false);
    expect(res.error).toContain("Multi-branch");
  });

  it("updates an existing branch and allows toggling inactive while another branch stays active", async () => {
    const upd = await updateBranchAction("22222222-2222-2222-2222-222222222223", {
      dealershipId: "11111111-1111-1111-1111-111111111111",
      name: "Parramatta Ute & 4x4 Yard",
      address: "88 Church St",
      suburb: "Parramatta",
      state: "NSW",
      postcode: "2150",
      phone: "(02) 9876 5499",
      licenceNumber: "MD #089124",
    });
    expect(upd.success).toBe(true);

    const deactivateSecond = await toggleBranchActiveAction({
      branchId: "22222222-2222-2222-2222-222222222223",
      isActive: false,
    });
    expect(deactivateSecond.success).toBe(true);

    // Trying to deactivate the last remaining active branch must be blocked
    const deactivateLast = await toggleBranchActiveAction({
      branchId: "22222222-2222-2222-2222-222222222222",
      isActive: false,
    });
    expect(deactivateLast.success).toBe(false);
    expect(deactivateLast.error).toContain("At least one dealership branch");
  });
});
