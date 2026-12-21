import { describe, expect, it } from "vitest";
import { calculateIndicativeRepayment } from "@/lib/finance/repayment";
import { TestDriveBookingSchema, VehicleOfferSchema } from "@/lib/validations/forms";

describe("Indicative Repayment Calculator & VDP Conversion Schemas", () => {
  it("calculates weekly, fortnightly, and monthly indicative repayments with interest", () => {
    const weekly = calculateIndicativeRepayment({
      vehiclePriceCents: 3000000, // $30,000
      depositCents: 300000, // $3,000 deposit -> $27,000 financed
      annualInterestRatePct: 8.99,
      termYears: 5,
      balloonPct: 0,
      frequency: "weekly",
    });

    expect(weekly.financedAmountCents).toBe(2700000);
    expect(weekly.periodsCount).toBe(260);
    expect(weekly.repaymentPerPeriodCents).toBeGreaterThan(12000);
    expect(weekly.repaymentPerPeriodCents).toBeLessThan(14000);
    expect(weekly.totalInterestCents).toBeGreaterThan(0);
  });

  it("handles 0% interest rate and balloon residual accurately", () => {
    const res = calculateIndicativeRepayment({
      vehiclePriceCents: 4000000, // $40,000
      depositCents: 0,
      annualInterestRatePct: 0,
      termYears: 4,
      balloonPct: 25, // $10,000 balloon
      frequency: "monthly",
    });

    expect(res.balloonAmountCents).toBe(1000000);
    expect(res.repaymentPerPeriodCents).toBe(Math.round(3000000 / 48));
    expect(res.totalInterestCents).toBe(0);
  });

  it("validates TestDriveBookingSchema and blocks bots/honeypot", () => {
    const valid = TestDriveBookingSchema.safeParse({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      vehicleTitle: "2021 Toyota RAV4 GXL",
      preferredDate: "2026-12-24",
      preferredTime: "10:00 AM",
      name: "Sarah Jenkins",
      email: "sarah@example.com.au",
      phone: "0412 345 678",
      honeypot: "",
      turnstileToken: "valid-token",
    });
    expect(valid.success).toBe(true);

    const bot = TestDriveBookingSchema.safeParse({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      vehicleTitle: "2021 Toyota RAV4 GXL",
      preferredDate: "2026-12-24",
      preferredTime: "10:00 AM",
      name: "Spam Bot",
      email: "bot@spam.com",
      phone: "0412 345 678",
      honeypot: "filled-by-bot",
      turnstileToken: "valid-token",
    });
    expect(bot.success).toBe(false);
  });

  it("validates VehicleOfferSchema and rejects missing Turnstile token or sub-$1,000 offer", () => {
    const valid = VehicleOfferSchema.safeParse({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      vehicleTitle: "2021 Toyota RAV4 GXL",
      advertisedPriceCents: 3499000,
      offerPriceCents: 3350000,
      name: "Daniel Lee",
      email: "daniel@example.com.au",
      phone: "0412 888 999",
      honeypot: "",
      turnstileToken: "valid-token",
    });
    expect(valid.success).toBe(true);

    const invalidOffer = VehicleOfferSchema.safeParse({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      vehicleTitle: "2021 Toyota RAV4 GXL",
      advertisedPriceCents: 3499000,
      offerPriceCents: 50000, // $500 < $1,000 min
      name: "Daniel Lee",
      email: "daniel@example.com.au",
      phone: "0412 888 999",
      honeypot: "",
      turnstileToken: "",
    });
    expect(invalidOffer.success).toBe(false);
  });
});
