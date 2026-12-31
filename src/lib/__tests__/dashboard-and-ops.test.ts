import { describe, expect, it } from "vitest";
import {
  buildDiscountAuditRows,
  buildSalespersonStatements,
} from "@/lib/accounting/discount-audit";
import { computeTenantActivitySummary } from "@/lib/super-admin/activity";
import {
  createPlatformAnnouncementAction,
  getActivePlatformAnnouncement,
  togglePlatformAnnouncementAction,
} from "@/lib/super-admin/announcements";
import { SAMPLE_VEHICLE_SALES } from "@/lib/accounting/data";
import { getGlobalStaffMembers } from "@/lib/team/team-store";
import type { SuperAdminDealershipRow } from "@/lib/super-admin/actions";

describe("Discount Audit & Salesperson Pay Statements", () => {
  it("computes margin percentages and flags low-margin deals", () => {
    const rows = buildDiscountAuditRows(SAMPLE_VEHICLE_SALES);
    expect(rows.length).toBe(SAMPLE_VEHICLE_SALES.length);
    expect(rows[0].marginPct).toBeGreaterThan(0);
  });

  it("computes salesperson compensation statements with commissions and base salary", () => {
    const members = getGlobalStaffMembers();
    const statements = buildSalespersonStatements(members, [
      {
        id: "comm-1",
        stockNumber: "S1038",
        salespersonName: "Jason Miller",
        grossMarginCents: 650_000,
        commissionRatePct: 10,
        commissionCents: 65_000,
        status: "pending",
        createdAt: "2026-12-01T00:00:00Z",
      },
    ]);

    const jason = statements.find((s) => s.name === "Jason Miller");
    expect(jason).toBeDefined();
    expect(jason?.dealsCount).toBe(1);
    expect(jason?.commissionsEarnedCents).toBe(65_000);
    expect(jason?.totalMonthlyEstimateCents).toBe((jason?.monthlySalaryCents || 0) + 65_000);
  });
});

describe("Super Admin Tenant Churn Analytics & Announcements", () => {
  it("classifies active, cooling, churn risk, and never-used dealerships", () => {
    const now = new Date("2026-12-08T00:00:00Z");
    const sample: SuperAdminDealershipRow[] = [
      {
        id: "d1",
        name: "Active Yard",
        slug: "active",
        email: "a@test.com.au",
        phone: "0400 000 001",
        abn: "1",
        planId: "plan_growth",
        subscriptionStatus: "active",
        trialEndsAt: null,
        createdAt: "2026-12-07T00:00:00Z",
        vehicleCount: 25,
        publishedCount: 20,
        leadCount: 10,
        primaryDomain: null,
        features: {
          facebook_aia: true,
          meta_social_suite: true,
          portal_syndication: true,
          two_way_sms: false,
          custom_branding: true,
          multi_branch: true,
        },
        metaSocialOverride: null,
      },
      {
        id: "d2",
        name: "Unused Yard",
        slug: "unused",
        email: "u@test.com.au",
        phone: "0400 000 002",
        abn: "2",
        planId: "plan_starter",
        subscriptionStatus: "trialing",
        trialEndsAt: "2026-12-20T00:00:00Z",
        createdAt: "2026-12-06T00:00:00Z",
        vehicleCount: 0,
        publishedCount: 0,
        leadCount: 0,
        primaryDomain: null,
        features: {
          facebook_aia: false,
          meta_social_suite: false,
          portal_syndication: false,
          two_way_sms: false,
          custom_branding: false,
          multi_branch: false,
        },
        metaSocialOverride: null,
      },
      {
        id: "d3",
        name: "Past Due Yard",
        slug: "past-due",
        email: "p@test.com.au",
        phone: "0400 000 003",
        abn: "3",
        planId: "plan_starter",
        subscriptionStatus: "past_due",
        trialEndsAt: null,
        createdAt: "2026-11-01T00:00:00Z",
        vehicleCount: 8,
        publishedCount: 5,
        leadCount: 1,
        primaryDomain: null,
        features: {
          facebook_aia: false,
          meta_social_suite: false,
          portal_syndication: false,
          two_way_sms: false,
          custom_branding: false,
          multi_branch: false,
        },
        metaSocialOverride: null,
      },
    ];

    const summary = computeTenantActivitySummary(sample, now);
    expect(summary.activeOrRecentCount).toBe(1);
    expect(summary.neverUsedCount).toBe(1);
    expect(summary.churnRiskCount).toBe(1);
    expect(summary.byDealershipId["d1"]).toBe("active");
    expect(summary.byDealershipId["d2"]).toBe("unused");
    expect(summary.byDealershipId["d3"]).toBe("churn_risk");
  });

  it("broadcasts and toggles platform-wide announcements", async () => {
    const created = await createPlatformAnnouncementAction({
      title: "Holiday Support Hours",
      message: "Support is online 24/7 across Australia.",
      severity: "info",
    });
    expect(created.success).toBe(true);

    const active = await getActivePlatformAnnouncement();
    expect(active?.title).toBe("Holiday Support Hours");

    if (created.announcement) {
      await togglePlatformAnnouncementAction(created.announcement.id, false);
      const afterHide = await getActivePlatformAnnouncement();
      expect(afterHide).toBeNull();
    }
  });
});
