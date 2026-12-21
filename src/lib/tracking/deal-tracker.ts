import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SAMPLE_VEHICLE_SALES } from "@/lib/accounting/data";

export interface PublicDealTrackingInfo {
  trackingToken: string;
  invoiceNumber: string;
  dealershipName: string;
  branchName: string;
  vehicleTitle: string;
  stockNumber: string;
  vin: string;
  saleDate: string;
  driveAwayTotalCents: number;
  tradeInAllowanceCents: number;
  netPayableCents: number;
  paymentMethod: string;
  statusLabel: string;
}

/**
 * Resolves a public buyer-facing deal/receipt tracking view by invoice/tracking token.
 * Strictly excludes vehicle_private cost/margin fields (AGENTS.md Rule 2).
 */
export async function resolvePublicDealTracking(
  rawToken: string
): Promise<PublicDealTrackingInfo | null> {
  const token = decodeURIComponent(rawToken || "").trim();
  if (!token || token.length > 80) return null;

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data: dealRow } = await admin
        .from("deals")
        .select(
          "id, deal_number, status, total_price_cents, trade_in_allowance_cents, deposit_applied_cents, payment_method, sale_date, created_at, vehicle_stock_number, vin, year, make, model, branch_name, dealership:dealerships(name), branch:branches(name), vehicle:vehicles(year, make, model, stock_number, vin)"
        )
        .eq("deal_number", token)
        .maybeSingle();

      if (dealRow) {
        const dealer = (dealRow.dealership as { name?: string } | null) || {};
        const branch = (dealRow.branch as { name?: string } | null) || {};
        const veh = (dealRow.vehicle as {
          year?: number;
          make?: string;
          model?: string;
          stock_number?: string;
          vin?: string;
        } | null) || {};
        const total = Number(dealRow.total_price_cents) || 0;
        const tradeIn = Number(dealRow.trade_in_allowance_cents) || 0;
        const deposit = Number(dealRow.deposit_applied_cents) || 0;
        const snapTitle = `${dealRow.year || veh.year || ""} ${dealRow.make || veh.make || ""} ${dealRow.model || veh.model || ""}`.trim();
        const statusText =
          dealRow.status === "settled"
            ? "Settled / Ready for Delivery"
            : dealRow.status === "deposit_taken"
            ? "Deposit Received — Vehicle Reserved"
            : dealRow.status === "quote"
            ? "Formal Quote Issued"
            : String(dealRow.status || "Confirmed");

        return {
          trackingToken: token,
          invoiceNumber: String(dealRow.deal_number || token),
          dealershipName: dealer.name || "Licensed Motor Dealership",
          branchName: String(dealRow.branch_name || branch.name || "Main Showroom"),
          vehicleTitle: snapTitle || "Vehicle",
          stockNumber: String(dealRow.vehicle_stock_number || veh.stock_number || "-"),
          vin: String(dealRow.vin || veh.vin || "-"),
          saleDate: dealRow.sale_date
            ? String(dealRow.sale_date)
            : dealRow.created_at
            ? new Date(String(dealRow.created_at)).toLocaleDateString("en-AU")
            : "-",
          driveAwayTotalCents: total,
          tradeInAllowanceCents: tradeIn,
          netPayableCents: Math.max(0, total - tradeIn - deposit),
          paymentMethod: String(dealRow.payment_method || "EFT / Bank Transfer"),
          statusLabel: statusText,
        };
      }
    } catch {
      // Fall through to demo lookup
    }
  }

  // Fallback for seeded demo invoices (e.g. INV-2026-001)
  const demoMatch = SAMPLE_VEHICLE_SALES.find(
    (s) => s.invoiceNumber.toLowerCase() === token.toLowerCase()
  );
  if (!demoMatch) return null;

  const tradeIn = demoMatch.tradeInAllowanceCents || 0;
  return {
    trackingToken: token,
    invoiceNumber: demoMatch.invoiceNumber,
    dealershipName: "Southern Auto Group Pty Ltd",
    branchName: demoMatch.branchName,
    vehicleTitle: `${demoMatch.year} ${demoMatch.make} ${demoMatch.model}`,
    stockNumber: demoMatch.vehicleStockNumber,
    vin: demoMatch.vin,
    saleDate: demoMatch.saleDate,
    driveAwayTotalCents: demoMatch.salePriceCents,
    tradeInAllowanceCents: tradeIn,
    netPayableCents: Math.max(0, demoMatch.salePriceCents - tradeIn),
    paymentMethod: demoMatch.paymentMethod,
    statusLabel: "Settled / Ready for Delivery",
  };
}
