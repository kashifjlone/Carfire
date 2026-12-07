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
});
