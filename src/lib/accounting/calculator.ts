import type { VehicleSaleLedgerItem, AccountingSummaryMetrics, GstScheme } from "@/lib/types/accounting";

/**
 * Calculates GST payable on an Australian motor dealer vehicle sale.
 * Under ATO Margin Scheme (s 75-10 GST Act 1999): GST = (Sale Price - Purchase Price) / 11
 * Under Full Taxable Supply: GST = Sale Price / 11
 */
export function calculateGstForSale(params: {
  salePriceCents: number;
  purchasePriceCents: number;
  scheme: GstScheme;
}): {
  gstPayableCents: number;
  grossMarginCents: number;
  netRevenueCents: number;
} {
  const { salePriceCents, purchasePriceCents, scheme } = params;
  const grossMarginCents = Math.max(0, salePriceCents - purchasePriceCents);

  let gstPayableCents = 0;
  if (scheme === "margin_scheme") {
    // 1/11th of the dealer margin
    gstPayableCents = Math.round(grossMarginCents / 11);
  } else {
    // 1/11th of total sale price
    gstPayableCents = Math.round(salePriceCents / 11);
  }

  const netRevenueCents = salePriceCents - gstPayableCents;

  return {
    gstPayableCents,
    grossMarginCents,
    netRevenueCents,
  };
}

/**
 * Aggregates vehicle sales ledger for Australian Business Activity Statement (BAS) reporting
 */
export function calculateAccountingSummary(items: VehicleSaleLedgerItem[]): AccountingSummaryMetrics {
  return items.reduce<AccountingSummaryMetrics>(
    (acc, item) => {
      acc.totalGrossSalesCents += item.salePriceCents;
      acc.totalGstPayableCents += item.gstPayableCents;
      acc.totalVehicleAcquisitionsCents += item.purchasePriceCents;
      acc.totalNetProfitCents += item.grossMarginCents - item.gstPayableCents;
      if (item.gstScheme === "margin_scheme") {
        acc.marginSchemeTransactionsCount += 1;
      } else {
        acc.fullTaxableTransactionsCount += 1;
      }
      return acc;
    },
    {
      totalGrossSalesCents: 0,
      totalGstPayableCents: 0,
      totalVehicleAcquisitionsCents: 0,
      totalNetProfitCents: 0,
      marginSchemeTransactionsCount: 0,
      fullTaxableTransactionsCount: 0,
    }
  );
}

/**
 * Formats ledger items into official Xero Sales Invoices CSV
 * Specification: https://central.xero.com/s/article/Import-sales-invoices-or-credit-notes
 */
export function generateXeroInvoicesCsv(items: VehicleSaleLedgerItem[]): string {
  const headers = [
    "*ContactName",
    "EmailAddress",
    "POAddressLine1",
    "*InvoiceNumber",
    "Reference",
    "*InvoiceDate",
    "*DueDate",
    "Description",
    "*Quantity",
    "*UnitAmount",
    "*AccountCode",
    "*TaxType",
  ];

  const rows = items.map((item) => {
    const saleAud = (item.salePriceCents / 100).toFixed(2);
    const taxType = item.gstScheme === "margin_scheme" ? "OUTPUT" : "OUTPUT";
    const desc = `${item.year} ${item.make} ${item.model} (VIN: ${item.vin}) - Stock #${item.vehicleStockNumber} [${item.gstScheme === "margin_scheme" ? "Margin Scheme applied" : "Taxable Supply"}]`;

    return [
      `"${item.buyerName.replace(/"/g, '""')}"`,
      `"${item.buyerEmail.replace(/"/g, '""')}"`,
      `"${item.buyerAddress.replace(/"/g, '""')}"`,
      `"${item.invoiceNumber}"`,
      `"Stock: ${item.vehicleStockNumber}"`,
      `"${item.saleDate}"`,
      `"${item.saleDate}"`,
      `"${desc.replace(/"/g, '""')}"`,
      "1",
      saleAud,
      "200", // Standard Xero Revenue Account Code: Sales - Used Cars
      taxType,
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}

/**
 * Formats ledger items into official MYOB AccountRight Sales Invoices CSV
 */
export function generateMyobInvoicesCsv(items: VehicleSaleLedgerItem[]): string {
  const headers = [
    "Co./Last Name",
    "First Name",
    "Invoice #",
    "Date",
    "Customer PO",
    "Ship Via",
    "Description",
    "Tax Inclusive",
    "Total Amount",
    "Account Number",
    "Tax Code",
  ];

  const rows = items.map((item) => {
    const saleAud = (item.salePriceCents / 100).toFixed(2);
    const desc = `${item.year} ${item.make} ${item.model} VIN:${item.vin}`;

    return [
      `"${item.buyerName.replace(/"/g, '""')}"`,
      '""',
      `"${item.invoiceNumber}"`,
      `"${item.saleDate}"`,
      `"STOCK-${item.vehicleStockNumber}"`,
      `"Delivery"`,
      `"${desc.replace(/"/g, '""')}"`,
      `"Y"`,
      saleAud,
      `"4-1000"`, // MYOB standard sales income code
      `"GST"`,
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}
