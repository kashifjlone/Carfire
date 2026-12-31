import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeNextFeatureFlags,
  resolveMetaSocialSuiteAccess,
  resolvePlanFeatures,
} from "@/lib/billing/entitlements";

const { requirePlatformAdminMock } = vi.hoisted(() => ({
  requirePlatformAdminMock: vi.fn(),
}));

vi.mock("@/lib/super-admin/auth", () => ({
  requirePlatformAdmin: requirePlatformAdminMock,
  SUPPORT_VIEW_COOKIE: "carfire_support_view_as",
}));

import { toggleDealershipFeatureAction } from "@/lib/super-admin/actions";

describe("Meta Social Suite Plan-Gating & Super Admin Override", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gates Meta Social Suite to Growth and Scale plans by default", () => {
    const starter = resolveMetaSocialSuiteAccess({
      planId: "plan_starter",
      featureFlags: null,
    });
    expect(starter.enabled).toBe(false);
    expect(starter.source).toBe("plan");
    expect(starter.override).toBeNull();
    expect(starter.reason).toContain("Growth or Scale");

    const growth = resolveMetaSocialSuiteAccess({
      planId: "plan_growth",
      featureFlags: {},
    });
    expect(growth.enabled).toBe(true);
    expect(growth.source).toBe("plan");
    expect(growth.override).toBeNull();

    const scale = resolveMetaSocialSuiteAccess({
      planId: "plan_scale",
      featureFlags: undefined,
    });
    expect(scale.enabled).toBe(true);
    expect(scale.source).toBe("plan");
    expect(scale.override).toBeNull();
  });

  it("falls back safely to Starter (locked) for unknown plan IDs", () => {
    const unknown = resolveMetaSocialSuiteAccess({
      planId: "legacy_unknown_tier",
      featureFlags: null,
    });
    expect(unknown.planId).toBe("plan_starter");
    expect(unknown.enabled).toBe(false);
    expect(unknown.source).toBe("plan");
  });

  it("honours explicit Super Admin Force ON and Force OFF overrides", () => {
    const forcedOn = resolveMetaSocialSuiteAccess({
      planId: "plan_starter",
      featureFlags: { meta_social_suite: true },
    });
    expect(forcedOn.enabled).toBe(true);
    expect(forcedOn.source).toBe("override_on");
    expect(forcedOn.override).toBe(true);

    const forcedOffGrowth = resolveMetaSocialSuiteAccess({
      planId: "plan_growth",
      featureFlags: { meta_social_suite: false },
    });
    expect(forcedOffGrowth.enabled).toBe(false);
    expect(forcedOffGrowth.source).toBe("override_off");
    expect(forcedOffGrowth.override).toBe(false);
    expect(forcedOffGrowth.reason).toContain("disabled for this dealership");

    const forcedOffScale = resolveMetaSocialSuiteAccess({
      planId: "plan_scale",
      featureFlags: { meta_social_suite: false },
    });
    expect(forcedOffScale.enabled).toBe(false);
    expect(forcedOffScale.source).toBe("override_off");
  });

  it("includes meta_social_suite in resolvePlanFeatures", () => {
    expect(resolvePlanFeatures("plan_starter", null).meta_social_suite).toBe(false);
    expect(resolvePlanFeatures("plan_growth", null).meta_social_suite).toBe(true);
    expect(resolvePlanFeatures("plan_scale", null).meta_social_suite).toBe(true);
    expect(
      resolvePlanFeatures("plan_starter", { meta_social_suite: true }).meta_social_suite
    ).toBe(true);
    expect(
      resolvePlanFeatures("plan_scale", { meta_social_suite: false }).meta_social_suite
    ).toBe(false);
  });

  it("computes next feature_flags cleanly for force_on, force_off, and inherit_plan (null)", () => {
    const base = { two_way_sms: true, meta_social_suite: true };

    expect(computeNextFeatureFlags(base, "meta_social_suite", false)).toEqual({
      two_way_sms: true,
      meta_social_suite: false,
    });

    const cleared = computeNextFeatureFlags(base, "meta_social_suite", null);
    expect(cleared).toEqual({ two_way_sms: true });
    expect("meta_social_suite" in cleared).toBe(false);

    expect(computeNextFeatureFlags(null, "meta_social_suite", true)).toEqual({
      meta_social_suite: true,
    });
  });

  it("rejects non-Super-Admin attempts to toggle Meta Social Suite override", async () => {
    requirePlatformAdminMock.mockResolvedValue({
      authorized: false,
      email: "dealer@example.com.au",
      userId: "user-1",
      error: "Forbidden: Platform Super-Admin privileges required.",
    });

    const res = await toggleDealershipFeatureAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      featureKey: "meta_social_suite",
      enabled: true,
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("Forbidden");
  });

  it("allows verified Super Admin to set or reset Meta Social Suite override", async () => {
    requirePlatformAdminMock.mockResolvedValue({
      authorized: true,
      email: "founder@carfire.com.au",
      userId: "super-1",
    });

    const resOn = await toggleDealershipFeatureAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      featureKey: "meta_social_suite",
      enabled: true,
    });
    expect(resOn.success).toBe(true);

    const resReset = await toggleDealershipFeatureAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      featureKey: "meta_social_suite",
      enabled: null,
    });
    expect(resReset.success).toBe(true);
  });
});
