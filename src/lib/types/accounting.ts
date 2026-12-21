export type GstScheme = "margin_scheme" | "full_taxable";

export interface VehicleSaleLedgerItem {
  id: string;
  invoiceNumber: string; // e.g. "INV-2024-0891"
  saleDate: string; // YYYY-MM-DD
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerAddress: string;
  vehicleStockNumber: string;
  vin: string;
  year: number;
  make: string;
  model: string;
  purchasePriceCents: number; // Cost of vehicle acquisition from private seller
  salePriceCents: number; // Total Drive-Away sale price
  grossMarginCents: number; // Sale Price - Acquisition Cost
  gstScheme: GstScheme;
  gstPayableCents: number; // Margin / 11 (if margin scheme) or Sale / 11 (if full taxable)
  netDealerRevenueCents: number; // Sale Price - GST Payable
  tradeInAllowanceCents?: number;
  depositAppliedCents?: number;
  advertisedPriceCents?: number;
  discountCents?: number;
  dealStatus?: "quote" | "deposit_taken" | "settled" | "cancelled";
  paymentMethod: "EFT / Bank Transfer" | "Finance Settlement" | "Card / Cash Deposit";
  branchName: string;
}

export interface AccountingSummaryMetrics {
  totalGrossSalesCents: number;
  totalGstPayableCents: number; // ATO BAS Label 1A
  totalVehicleAcquisitionsCents: number;
  totalNetProfitCents: number;
  marginSchemeTransactionsCount: number;
  fullTaxableTransactionsCount: number;
}
