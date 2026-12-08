import { describe, expect, it } from "vitest";
import {
  getDefaultStorefrontBranding,
  mergeBrandingWithDefaults,
  StorefrontBrandingSchema,
} from "@/lib/branding/schema";

describe("Bounded Storefront Branding Settings (ADR-41)", () => {
  const dealerId = "11111111-1111-1111-1111-111111111111";

  it("validates strict 6-digit hex colours and rejects invalid CSS/HTML payloads", () => {
    const valid = StorefrontBrandingSchema.safeParse({
      ...getDefaultStorefrontBranding(dealerId),
      primaryColor: "#e11d48",
      accentColor: "#111827",
      heroHeadline: "Sydney Prestige Used Cars",
    });
    expect(valid.success).toBe(true);

    const badColor = StorefrontBrandingSchema.safeParse({
      ...getDefaultStorefrontBranding(dealerId),
      primaryColor: "red; background: url(javascript:alert(1))",
    });
    expect(badColor.success).toBe(false);

    const badLogo = StorefrontBrandingSchema.safeParse({
      ...getDefaultStorefrontBranding(dealerId),
      logoUrl: "javascript:alert(1)",
    });
    expect(badLogo.success).toBe(false);
  });

  it("falls back safely to defaults when persisted branding JSON is malformed", () => {
    const merged = mergeBrandingWithDefaults(dealerId, { primaryColor: "not-a-hex" });
    expect(merged.primaryColor).toBe("#2563eb");
    expect(merged.heroHeadline).toContain("Quality Used Cars");
  });

  it("validates Australian bank BSB, account number, and invoice letterhead URLs", () => {
    const validBank = StorefrontBrandingSchema.safeParse({
      ...getDefaultStorefrontBranding(dealerId),
      legalEntityName: "Harbour City Motors Pty Ltd",
      abn: "53 004 085 616",
      dealerLicenceNumber: "MD #091234",
      invoiceHeaderUrl: "https://cdn.example.com/header.png",
      bankName: "Commonwealth Bank",
      bankAccountName: "Harbour City Motors Trust",
      bankBsb: "062-000",
      bankAccountNumber: "10293847",
      payId: "accounts@harbourmotors.com.au",
    });
    expect(validBank.success).toBe(true);

    const badBsb = StorefrontBrandingSchema.safeParse({
      ...getDefaultStorefrontBranding(dealerId),
      bankBsb: "12-34",
    });
    expect(badBsb.success).toBe(false);

    const badHeaderUrl = StorefrontBrandingSchema.safeParse({
      ...getDefaultStorefrontBranding(dealerId),
      invoiceHeaderUrl: "javascript:alert(1)",
    });
    expect(badHeaderUrl.success).toBe(false);
  });
});
