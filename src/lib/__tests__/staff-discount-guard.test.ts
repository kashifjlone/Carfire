import { describe, expect, it } from "vitest";
import { checkStaffDiscountCap } from "@/lib/team/discount-guard";
import { updateStaffCompensationAction } from "@/lib/team/actions";
import { getGlobalStaffMembers } from "@/lib/team/team-store";

describe("Staff Discount Cap & Compensation Controls", () => {
  it("allows owner/admin to bypass discount caps while enforcing sales caps", () => {
    const ownerCheck = checkStaffDiscountCap({
      role: "owner",
      maxDiscountCents: 0,
      maxDiscountPct: 0,
      vehiclePriceCents: 3_000_000,
      proposedDiscountCents: 500_000,
    });
    expect(ownerCheck.allowed).toBe(true);

    const salesWithinCap = checkStaffDiscountCap({
      role: "sales",
      maxDiscountCents: 50_000,
      maxDiscountPct: 3,
      vehiclePriceCents: 3_000_000,
      proposedDiscountCents: 45_000,
    });
    expect(salesWithinCap.allowed).toBe(true);
    expect(salesWithinCap.requiresManagerApproval).toBe(false);

    const salesOverDollarCap = checkStaffDiscountCap({
      role: "sales",
      maxDiscountCents: 50_000,
      maxDiscountPct: 5,
      vehiclePriceCents: 3_000_000,
      proposedDiscountCents: 80_000,
    });
    expect(salesOverDollarCap.allowed).toBe(false);
    expect(salesOverDollarCap.requiresManagerApproval).toBe(true);
    expect(salesOverDollarCap.reason).toContain("exceeds staff $ cap");

    const salesOverPctCap = checkStaffDiscountCap({
      role: "sales",
      maxDiscountCents: 200_000,
      maxDiscountPct: 2,
      vehiclePriceCents: 2_000_000,
      proposedDiscountCents: 100_000, // 5%
    });
    expect(salesOverPctCap.allowed).toBe(false);
    expect(salesOverPctCap.reason).toContain("exceeds staff % cap");
  });

  it("updates staff discount cap and commission/salary in team store", async () => {
    const res = await updateStaffCompensationAction({
      memberId: "staff-3",
      maxDiscountCents: 75_000,
      maxDiscountPct: 4,
      commissionRateBps: 200,
      monthlySalaryCents: 600_000,
    });
    expect(res.success).toBe(true);

    const updated = getGlobalStaffMembers().find((m) => m.id === "staff-3");
    expect(updated?.maxDiscountCents).toBe(75_000);
    expect(updated?.maxDiscountPct).toBe(4);
    expect(updated?.commissionRateBps).toBe(200);
    expect(updated?.monthlySalaryCents).toBe(600_000);
  });
});
