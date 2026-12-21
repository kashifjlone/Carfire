import { describe, expect, it } from "vitest";
import {
  ACL_CONSUMER_GUARANTEE_NOTICE,
  DEFAULT_HANDOVER_CHECKLIST,
  buildContractFinancialSummary,
  getCoolingOffRule,
} from "@/lib/compliance/contract-of-sale";
import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";

describe("Australian Contract of Sale & Delivery Handover Compliance", () => {
  it("returns state-accurate statutory cooling-off rules for NSW, VIC, QLD, and WA", () => {
    const nsw = getCoolingOffRule("NSW");
    expect(nsw.hasStatutoryCoolingOff).toBe(true);
    expect(nsw.legislation).toContain("2013 (NSW)");

    const vic = getCoolingOffRule("VIC");
    expect(vic.hasStatutoryCoolingOff).toBe(true);
    expect(vic.coolingOffSummary).toContain("3 clear business days");

    const qld = getCoolingOffRule("QLD");
    expect(qld.hasStatutoryCoolingOff).toBe(true);
    expect(qld.coolingOffSummary).toContain("1 business day");

    const wa = getCoolingOffRule("WA");
    expect(wa.hasStatutoryCoolingOff).toBe(false);
  });

  it("includes mandatory ACL Consumer Guarantee wording and 6-point handover checklist", () => {
    expect(ACL_CONSUMER_GUARANTEE_NOTICE).toContain("Australian Consumer Law");
    expect(ACL_CONSUMER_GUARANTEE_NOTICE).toContain("cannot be excluded");
    expect(DEFAULT_HANDOVER_CHECKLIST.length).toBe(6);
  });

  it("computes net balance due after trade-in allowance and deposit applied", () => {
    const sampleSale: VehicleSaleLedgerItem = {
      id: "deal-1",
      invoiceNumber: "INV-2026-0010",
      saleDate: "2026-12-21",
      buyerName: "Liam Cooper",
      buyerEmail: "liam@example.com.au",
      buyerPhone: "0412 345 678",
      buyerAddress: "12 High St, Parramatta NSW 2150",
      vehicleStockNumber: "A10265",
      vin: "6T1AA11A11A123456",
      year: 2023,
      make: "Toyota",
      model: "RAV4",
      purchasePriceCents: 2800000,
      salePriceCents: 3450000,
      grossMarginCents: 650000,
      gstScheme: "margin_scheme",
      gstPayableCents: 59091,
      netDealerRevenueCents: 3390909,
      discountCents: 50000,
      tradeInAllowanceCents: 1000000,
      depositAppliedCents: 100000,
      paymentMethod: "EFT / Bank Transfer",
      branchName: "Main Showroom",
    };

    const summary = buildContractFinancialSummary(sampleSale);
    expect(summary.agreedDriveAwayCents).toBe(3450000);
    expect(summary.netBalanceDueCents).toBe(2350000);
    expect(summary.discountCents).toBe(50000);
  });
});
