import type { StaffRole } from "@/lib/types/team";

export interface StaffDiscountCheckInput {
  role: StaffRole;
  maxDiscountCents?: number;
  maxDiscountPct?: number;
  vehiclePriceCents: number;
  proposedDiscountCents: number;
}

export interface StaffDiscountCheckResult {
  allowed: boolean;
  requiresManagerApproval: boolean;
  reason?: string;
}

/**
 * Enforces per-staff discount caps (inspired by enterprise POS/lab discount limits).
 * Owners and Admins bypass caps. Sales/Managers must stay within configured $ and % caps.
 */
export function checkStaffDiscountCap(
  input: StaffDiscountCheckInput
): StaffDiscountCheckResult {
  if (input.proposedDiscountCents <= 0) {
    return { allowed: true, requiresManagerApproval: false };
  }

  if (input.role === "owner" || input.role === "admin") {
    return { allowed: true, requiresManagerApproval: false };
  }

  if (input.role === "viewer") {
    return {
      allowed: false,
      requiresManagerApproval: true,
      reason: "Viewers cannot apply vehicle discounts.",
    };
  }

  const maxCents = input.maxDiscountCents ?? 0;
  const maxPct = input.maxDiscountPct ?? 0;

  // If no cap is configured (> 0), require manager approval for any discount by sales
  if (maxCents === 0 && maxPct === 0) {
    return {
      allowed: false,
      requiresManagerApproval: true,
      reason: "No self-serve discount allowance configured; Manager approval required.",
    };
  }

  if (maxCents > 0 && input.proposedDiscountCents > maxCents) {
    return {
      allowed: false,
      requiresManagerApproval: true,
      reason: `Discount exceeds staff $ cap ($${(maxCents / 100).toFixed(0)}). Manager approval required.`,
    };
  }

  if (maxPct > 0 && input.vehiclePriceCents > 0) {
    const pct = (input.proposedDiscountCents / input.vehiclePriceCents) * 100;
    if (pct > maxPct) {
      return {
        allowed: false,
        requiresManagerApproval: true,
        reason: `Discount (${pct.toFixed(1)}%) exceeds staff % cap (${maxPct}%). Manager approval required.`,
      };
    }
  }

  return { allowed: true, requiresManagerApproval: false };
}
