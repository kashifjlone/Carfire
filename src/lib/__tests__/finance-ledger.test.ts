import { describe, expect, it } from "vitest";
import {
  calculateSalesCommissionCents,
  calculateTrueNetProfitCents,
} from "@/lib/accounting/finance-types";

describe("Yard Overheads, Commissions & True Net Profit (ADR-42)", () => {
  it("calculates salesperson commission from gross margin accurately", () => {
    expect(calculateSalesCommissionCents(500000, 10)).toBe(50000);
    expect(calculateSalesCommissionCents(-10000, 10)).toBe(0);
  });

  it("deducts yard overheads and commissions from gross dealer profit", () => {
    const net = calculateTrueNetProfitCents({
      grossDealerProfitCents: 2_500_000, // $25,000
      totalExpensesCents: 650_000, // $6,500 rent/ads
      totalCommissionsCents: 250_000, // $2,500 staff commissions
    });
    expect(net).toBe(1_600_000); // $16,000 true net
  });
});
