import { describe, expect, it } from "vitest";
import { evaluateSubscriptionLock } from "@/lib/billing/subscription-lock";
import { evaluateVehiclePublishQuota } from "@/lib/billing/entitlements";
import {
  createDealershipBySuperAdminAction,
  listSaasPaymentsAction,
  recordSaasPaymentAction,
  updateDealerCommercialTermsAction,
} from "@/lib/super-admin/billing-actions";

describe("Real-Time Subscription Lock Guard", () => {
  const now = new Date("2026-12-11T00:00:00Z");

  it("locks expired trials, expired paid periods, and canceled/suspended accounts", () => {
    expect(
      evaluateSubscriptionLock({
        subscriptionStatus: "trialing",
        trialEndsAt: "2026-12-10T00:00:00Z",
        now,
      }).locked
    ).toBe(true);

    expect(
      evaluateSubscriptionLock({
        subscriptionStatus: "active",
        subscriptionEndsAt: "2026-12-10T23:59:00Z",
        now,
      }).locked
    ).toBe(true);

    expect(
      evaluateSubscriptionLock({
        subscriptionStatus: "canceled",
        now,
      }).locked
    ).toBe(true);
  });

  it("allows active trials, valid paid periods, and read-only support view", () => {
    expect(
      evaluateSubscriptionLock({
        subscriptionStatus: "trialing",
        trialEndsAt: "2026-12-20T00:00:00Z",
        now,
      }).locked
    ).toBe(false);

    expect(
      evaluateSubscriptionLock({
        subscriptionStatus: "canceled",
        isSupportView: true,
        now,
      }).locked
    ).toBe(false);
  });
});

describe("SaaS Owner Payment Ledger, Commercial Terms & Custom Quotas", () => {
  it("records a bank transfer payment and extends subscription period", async () => {
    const res = await recordSaasPaymentAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      dealershipName: "Southern Auto Group",
      amountCents: 34900,
      paymentMethod: "bank_transfer",
      referenceNumber: "EFT-TEST-999",
      periodDays: 30,
      notes: "Monthly renewal",
    });

    expect(res.success).toBe(true);
    expect(res.payment?.amountCents).toBe(34900);
    expect(res.subscriptionEndsAt).toBeDefined();

    const list = await listSaasPaymentsAction();
    expect(list.some((p) => p.referenceNumber === "EFT-TEST-999")).toBe(true);
  });

  it("supports Super Admin dealership creation, commercial terms, and custom vehicle quota overrides", async () => {
    const created = await createDealershipBySuperAdminAction({
      name: "Melbourne Prestige Auto",
      abn: "53004085616",
      email: "owner@melbourneprestige.com.au",
      phone: "0412 345 678",
      state: "VIC",
      planId: "plan_starter",
      negotiatedFeeCents: 14900,
      billingCycle: "monthly",
      trialDays: 14,
    });
    expect(created.success).toBe(true);

    const terms = await updateDealerCommercialTermsAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      negotiatedFeeCents: 14900,
      billingCycle: "quarterly",
      customMaxVehicles: 40,
    });
    expect(terms.success).toBe(true);

    const quota = evaluateVehiclePublishQuota({
      planId: "plan_starter", // default 25
      currentPublishedCount: 30,
      incomingAdditionalPublished: 5,
      customMaxVehicles: 40,
    });
    expect(quota.allowed).toBe(true);
    expect(quota.maxVehicles).toBe(40);
  });
});
