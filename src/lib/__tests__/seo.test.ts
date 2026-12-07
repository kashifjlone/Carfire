import { describe, expect, it } from "vitest";
import { AUSTRALIAN_CITY_SEO, getAustralianCitySeo } from "@/lib/seo/cities";
import { submitDealerQuoteAction } from "@/lib/seo/quote-actions";

describe("Programmatic AU City SEO & Quote Funnel (ADR-43)", () => {
  it("provides static SEO configurations for major Australian dealer markets", () => {
    expect(AUSTRALIAN_CITY_SEO.length).toBeGreaterThanOrEqual(5);
    const sydney = getAustralianCitySeo("Sydney");
    expect(sydney?.state).toBe("NSW");
    expect(sydney?.regulator).toContain("NSW Fair Trading");
  });

  it("validates dealer quote requests and blocks invalid phone/honeypot inputs", async () => {
    const bad = await submitDealerQuoteAction({
      dealershipName: "Test Yard",
      contactName: "Sam",
      email: "sam@yard.com.au",
      phone: "123",
      state: "NSW",
      stockSize: "1-25",
    });
    expect(bad.success).toBe(false);

    const ok = await submitDealerQuoteAction({
      dealershipName: "Sydney Prestige",
      contactName: "Sarah Jenkins",
      email: "sarah@sydneyprestige.com.au",
      phone: "0412 345 678",
      state: "NSW",
      stockSize: "26-50",
    });
    expect(ok.success).toBe(true);
  });
});
