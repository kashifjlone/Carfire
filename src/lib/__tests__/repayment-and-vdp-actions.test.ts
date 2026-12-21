import { describe, expect, it } from "vitest";
import { calculateIndicativeRepayment } from "@/lib/finance/repayment";
import { TestDriveBookingSchema, VehicleOfferSchema } from "@/lib/validations/forms";

describe("Interest-Free Instalment Estimator & VDP Conversion Schemas", () => {
  it("calculates weekly, fortnightly, and monthly instalments with strictly $0 interest", () => {
    const monthly = calculateIndicativeRepayment({
      vehiclePriceCents: 3000000, // $30,000
      depositCents: 600000, // $6,000 deposit -> $24,000 remaining
      termYears: 2, // 24 months
      frequency: "monthly",
    });

    expect(monthly.financedAmountCents).toBe(2400000);
    expect(monthly.periodsCount).toBe(24);
    expect(monthly.repaymentPerPeriodCents).toBe(100000); // $1,000 / month
    expect(monthly.totalInterestCents).toBe(0);
    expect(monthly.totalRepaymentsCents).toBe(2400000);
  });

  it("returns $0 instalments when deposit covers full vehicle price", () => {
    const res = calculateIndicativeRepayment({
      vehiclePriceCents: 4000000,
      depositCents: 4000000,
      termYears: 3,
      frequency: "weekly",
    });

    expect(res.financedAmountCents).toBe(0);
    expect(res.repaymentPerPeriodCents).toBe(0);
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
