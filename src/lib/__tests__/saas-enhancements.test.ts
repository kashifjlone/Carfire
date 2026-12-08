import { describe, expect, it } from "vitest";
import { buildSubscriptionNotice } from "@/lib/billing/subscription-notice";
import {
  buildInvoiceWhatsAppMessage,
  buildWhatsAppShareUrl,
  normalizeAustralianWhatsAppPhone,
} from "@/lib/whatsapp/share";
import { resolvePublicDealTracking } from "@/lib/tracking/deal-tracker";
import { canUseAdvancedBranding, sanitizeBrandingForPlan } from "@/lib/branding/plan-gate";
import { getDefaultStorefrontBranding } from "@/lib/branding/schema";

describe("In-App Subscription Notice Banner", () => {
  it("warns when trial is within 7 days and flags critical when expired or past_due", () => {
    const now = new Date("2026-12-08T00:00:00Z");

    const warn = buildSubscriptionNotice({
      subscriptionStatus: "trialing",
      trialEndsAt: "2026-12-12T00:00:00Z",
      planTier: "starter",
      now,
    });
    expect(warn?.severity).toBe("warning");
    expect(warn?.title).toContain("4 Days");

    const expired = buildSubscriptionNotice({
      subscriptionStatus: "trialing",
      trialEndsAt: "2026-12-07T00:00:00Z",
      planTier: "starter",
      now,
    });
    expect(expired?.severity).toBe("critical");

    const pastDue = buildSubscriptionNotice({
      subscriptionStatus: "past_due",
      planTier: "growth",
      now,
    });
    expect(pastDue?.severity).toBe("critical");
    expect(pastDue?.title).toBe("Payment Overdue");

    const active = buildSubscriptionNotice({
      subscriptionStatus: "active",
      planTier: "scale",
      now,
    });
    expect(active).toBeNull();
  });
});

describe("WhatsApp Share Helper & Public Deal Tracker", () => {
  it("normalizes Australian mobile numbers and formats invoice share URLs", () => {
    expect(normalizeAustralianWhatsAppPhone("0412 345 678")).toBe("61412345678");
    expect(normalizeAustralianWhatsAppPhone("+61 412 345 678")).toBe("61412345678");

    const msg = buildInvoiceWhatsAppMessage({
      buyerName: "Liam",
      invoiceNumber: "INV-2026-001",
      vehicleTitle: "2022 Toyota RAV4 Hybrid",
      salePriceCents: 4_290_000,
      netPayableCents: 4_290_000,
      dealershipName: "Peninsula Motor Group",
      trackingUrl: "https://peninsula.carfire.com.au/track/INV-2026-001",
      bankBsb: "062-000",
      bankAccountNumber: "10293847",
    });

    const url = buildWhatsAppShareUrl({ phone: "0412 345 678", message: msg });
    expect(url).toContain("https://wa.me/61412345678?text=");
    expect(decodeURIComponent(url)).toContain("BSB 062-000");
    expect(decodeURIComponent(url)).toContain("/track/INV-2026-001");
  });

  it("resolves public deal tracking for valid demo invoice and returns null for unknown", async () => {
    const found = await resolvePublicDealTracking("INV-2024-0412");
    expect(found).not.toBeNull();
    expect(found?.invoiceNumber).toBe("INV-2024-0412");
    expect(found?.driveAwayTotalCents).toBeGreaterThan(0);

    const missing = await resolvePublicDealTracking("NON-EXISTENT-TOKEN-999");
    expect(missing).toBeNull();
  });
});

describe("Server-Side Plan-Gated Branding Sanitizer", () => {
  it("strips advanced print fields on starter plan unless granted by Super Admin", () => {
    const base = {
      ...getDefaultStorefrontBranding("11111111-1111-1111-1111-111111111111"),
      invoiceHeaderUrl: "https://cdn.example.com/header.png",
      invoiceFooterNote: "Thank you!",
      watermarkText: "CERTIFIED",
    };

    expect(canUseAdvancedBranding({ planTier: "starter", featureFlags: {} })).toBe(false);
    const starterSanitized = sanitizeBrandingForPlan(base, false);
    expect(starterSanitized.invoiceHeaderUrl).toBe("");
    expect(starterSanitized.watermarkText).toBe("");

    expect(
      canUseAdvancedBranding({
        planTier: "starter",
        featureFlags: { advanced_branding: true },
      })
    ).toBe(true);
    expect(canUseAdvancedBranding({ planTier: "growth", featureFlags: {} })).toBe(true);
    const growthKept = sanitizeBrandingForPlan(base, true);
    expect(growthKept.invoiceHeaderUrl).toBe("https://cdn.example.com/header.png");
    expect(growthKept.watermarkText).toBe("CERTIFIED");
  });
});
