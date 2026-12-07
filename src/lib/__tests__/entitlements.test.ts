import { describe, expect, it } from "vitest";
import {
  evaluateVehiclePublishQuota,
  normalizePlanId,
  resolvePlanFeatures,
} from "@/lib/billing/entitlements";

describe("Plan Limits & Per-Tenant Feature Gating (ADR-39)", () => {
  it("normalises unknown plan IDs safely to plan_starter", () => {
    expect(normalizePlanId("plan_growth")).toBe("plan_growth");
    expect(normalizePlanId("plan_scale")).toBe("plan_scale");
    expect(normalizePlanId("invalid_plan")).toBe("plan_starter");
    expect(normalizePlanId(undefined)).toBe("plan_starter");
  });

  it("enforces maxVehicles quota per subscription tier", () => {
    const underLimit = evaluateVehiclePublishQuota({
      planId: "plan_starter",
      currentPublishedCount: 24,
      incomingAdditionalPublished: 1,
    });
    expect(underLimit.allowed).toBe(true);
    expect(underLimit.maxVehicles).toBe(25);

    const overLimit = evaluateVehiclePublishQuota({
      planId: "plan_starter",
      currentPublishedCount: 25,
      incomingAdditionalPublished: 1,
    });
    expect(overLimit.allowed).toBe(false);
    expect(overLimit.error).toContain("Starter Plan limit reached (25");

    const growthAllowed = evaluateVehiclePublishQuota({
      planId: "plan_growth",
      currentPublishedCount: 25,
      incomingAdditionalPublished: 10,
    });
    expect(growthAllowed.allowed).toBe(true);
    expect(growthAllowed.maxVehicles).toBe(50);
  });

  it("resolves plan feature defaults and honours explicit super-admin overrides", () => {
    const starterDefaults = resolvePlanFeatures("plan_starter", null);
    expect(starterDefaults.facebook_aia).toBe(false);
    expect(starterDefaults.two_way_sms).toBe(false);
    expect(starterDefaults.custom_branding).toBe(true);

    const starterWithOverride = resolvePlanFeatures("plan_starter", {
      facebook_aia: true,
      custom_branding: false,
    });
    expect(starterWithOverride.facebook_aia).toBe(true);
    expect(starterWithOverride.custom_branding).toBe(false);
  });
});
