import { describe, expect, it } from "vitest";
import { buildDealNumber, calculateDealFinancials } from "@/lib/deals/calculations";

describe("Deals, Negotiation & Tax Invoice Engine", () => {
  it("calculates ATO Margin Scheme (Div 75) GST, trade-in, deposit, and net balance accurately", () => {
    const res = calculateDealFinancials({
      advertisedPriceCents: 3500000, // $35,000
      discountCents: 150000, // -$1,500 negotiated discount -> $33,500 sale price
      tradeInAllowanceCents: 800000, // -$8,000 trade-in
      depositAppliedCents: 100000, // -$1,000 deposit
      purchaseCostCents: 2690000, // $26,900 acquisition + recon
      gstScheme: "margin_scheme",
    });

    expect(res.salePriceCents).toBe(3350000);
    expect(res.grossMarginCents).toBe(660000); // $6,600 margin
    expect(res.gstPayableCents).toBe(60000); // $6,600 / 11 = $600 GST
    expect(res.netDealerRevenueCents).toBe(3290000);
    expect(res.netBalancePayableCents).toBe(2450000); // $33,500 - $8,000 - $1,000 = $24,500
  });

  it("calculates Full Taxable Supply (10% GST = 1/11th of sale price) accurately", () => {
    const res = calculateDealFinancials({
      advertisedPriceCents: 4400000, // $44,000
      discountCents: 0,
      tradeInAllowanceCents: 0,
      depositAppliedCents: 50000, // $500 deposit
      purchaseCostCents: 3600000,
      gstScheme: "full_taxable",
    });

    expect(res.salePriceCents).toBe(4400000);
    expect(res.gstPayableCents).toBe(400000); // $4,000 GST
    expect(res.netDealerRevenueCents).toBe(4000000);
    expect(res.netBalancePayableCents).toBe(4350000);
  });

  it("floors Margin Scheme GST at zero when a vehicle sells below acquisition cost", () => {
    const res = calculateDealFinancials({
      advertisedPriceCents: 2000000,
      discountCents: 200000,
      tradeInAllowanceCents: 0,
      depositAppliedCents: 0,
      purchaseCostCents: 2100000,
      gstScheme: "margin_scheme",
    });

    expect(res.grossMarginCents).toBe(-300000);
    expect(res.gstPayableCents).toBe(0);
  });

  it("formats deal numbers with distinct prefixes for Quote, Deposit, and Settled Invoice", () => {
    expect(buildDealNumber("quote", 7, 2026)).toBe("QTE-2026-0007");
    expect(buildDealNumber("deposit_taken", 42, 2026)).toBe("DEP-2026-0042");
    expect(buildDealNumber("settled", 105, 2026)).toBe("INV-2026-0105");
  });
});
