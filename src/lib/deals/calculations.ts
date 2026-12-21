import type { GstScheme } from "@/lib/types/accounting";

export type DealStatus = "quote" | "deposit_taken" | "settled" | "cancelled";

export interface DealFinancialInput {
  advertisedPriceCents: number;
  discountCents: number;
  tradeInAllowanceCents: number;
  depositAppliedCents: number;
  purchaseCostCents: number;
  gstScheme: GstScheme;
}

export interface DealFinancialBreakdown {
  advertisedPriceCents: number;
  discountCents: number;
  salePriceCents: number;
  tradeInAllowanceCents: number;
  depositAppliedCents: number;
  netBalancePayableCents: number;
  purchaseCostCents: number;
  grossMarginCents: number;
  gstPayableCents: number;
  netDealerRevenueCents: number;
}

/**
 * Pure ATO-compliant deal & tax invoice calculation engine.
 * - Margin Scheme (ATO Div 75): GST = max(0, round((Sale - PurchaseCost) / 11))
 * - Full Taxable Supply: GST = round(Sale / 11)
 * - ACL s 48: salePriceCents is always the single total Drive-Away price.
 */
export function calculateDealFinancials(input: DealFinancialInput): DealFinancialBreakdown {
  const advertisedPriceCents = Math.max(0, Math.round(input.advertisedPriceCents));
  const discountCents = Math.max(0, Math.min(advertisedPriceCents - 100, Math.round(input.discountCents)));
  const salePriceCents = Math.max(100, advertisedPriceCents - discountCents);
  const tradeInAllowanceCents = Math.max(0, Math.round(input.tradeInAllowanceCents));
  const depositAppliedCents = Math.max(0, Math.round(input.depositAppliedCents));
  const purchaseCostCents = Math.max(0, Math.round(input.purchaseCostCents));

  const grossMarginCents = salePriceCents - purchaseCostCents;
  const gstPayableCents =
    input.gstScheme === "margin_scheme"
      ? Math.max(0, Math.round(grossMarginCents / 11))
      : Math.round(salePriceCents / 11);

  const netDealerRevenueCents = salePriceCents - gstPayableCents;
  const netBalancePayableCents = Math.max(
    0,
    salePriceCents - tradeInAllowanceCents - depositAppliedCents
  );

  return {
    advertisedPriceCents,
    discountCents,
    salePriceCents,
    tradeInAllowanceCents,
    depositAppliedCents,
    netBalancePayableCents,
    purchaseCostCents,
    grossMarginCents,
    gstPayableCents,
    netDealerRevenueCents,
  };
}

/**
 * Formats a sequential tax invoice or quote number:
 * - settled: INV-2026-0421
 * - deposit_taken: DEP-2026-0421
 * - quote: QTE-2026-0421
 */
export function buildDealNumber(status: DealStatus, sequenceNumber: number, year = new Date().getFullYear()): string {
  const prefix = status === "settled" ? "INV" : status === "deposit_taken" ? "DEP" : "QTE";
  return `${prefix}-${year}-${String(Math.max(1, sequenceNumber)).padStart(4, "0")}`;
}
