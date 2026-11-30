import { describe, it, expect } from "vitest";
import {
  calculateGstForSale,
  calculateAccountingSummary,
  generateXeroInvoicesCsv,
  generateMyobInvoicesCsv,
} from "@/lib/accounting/calculator";
import { SAMPLE_VEHICLE_SALES } from "@/lib/accounting/data";

describe("Australian Motor Dealer Accounting & GST Engine", () => {
  it("calculates GST under ATO Margin Scheme (s 75-10 GST Act 1999)", () => {
    // $26,990 Sale, $21,500 Purchase => $5,490 Margin
    // GST = $5,490 / 11 = $499.09 (49909 cents)
    const result = calculateGstForSale({
      salePriceCents: 2699000,
      purchasePriceCents: 2150000,
      scheme: "margin_scheme",
    });

    expect(result.grossMarginCents).toBe(549000);
    expect(result.gstPayableCents).toBe(49909);
    expect(result.netRevenueCents).toBe(2699000 - 49909);
  });

  it("calculates GST under Full Taxable Supply (10% GST on total)", () => {
    // $42,500 Sale Price => GST = $42,500 / 11 = $3,863.64 (386364 cents)
    const result = calculateGstForSale({
      salePriceCents: 4250000,
      purchasePriceCents: 3400000,
      scheme: "full_taxable",
    });

    expect(result.grossMarginCents).toBe(850000);
    expect(result.gstPayableCents).toBe(386364);
  });

  it("calculates accounting summary and BAS 1A metrics correctly", () => {
    const summary = calculateAccountingSummary(SAMPLE_VEHICLE_SALES);

    expect(summary.totalGrossSalesCents).toBeGreaterThan(0);
    expect(summary.totalGstPayableCents).toBeGreaterThan(0);
    expect(summary.totalNetProfitCents).toBeGreaterThan(0);
    expect(summary.marginSchemeTransactionsCount).toBe(3);
    expect(summary.fullTaxableTransactionsCount).toBe(1);
  });

  it("generates compliant Xero sales invoices CSV format", () => {
    const csv = generateXeroInvoicesCsv(SAMPLE_VEHICLE_SALES);

    // Verify required Xero headers
    expect(csv).toContain("*ContactName");
    expect(csv).toContain("*InvoiceNumber");
    expect(csv).toContain("*UnitAmount");
    expect(csv).toContain("*AccountCode");
    expect(csv).toContain("*TaxType");

    // Verify row values
    expect(csv).toContain("Michael Chang");
    expect(csv).toContain("INV-2024-0412");
    expect(csv).toContain("26990.00");
    expect(csv).toContain("200"); // Used car sales account
  });

  it("generates compliant MYOB AccountRight sales invoices CSV format", () => {
    const csv = generateMyobInvoicesCsv(SAMPLE_VEHICLE_SALES);

    // Verify required MYOB headers
    expect(csv).toContain("Co./Last Name");
    expect(csv).toContain("Invoice #");
    expect(csv).toContain("Tax Inclusive");
    expect(csv).toContain("Tax Code");

    // Verify row values
    expect(csv).toContain("Michael Chang");
    expect(csv).toContain("INV-2024-0412");
    expect(csv).toContain("GST");
  });
});
