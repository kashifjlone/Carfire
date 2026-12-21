"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/rbac";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { checkStaffDiscountCap } from "@/lib/team/discount-guard";
import { fetchTenantTeamMembers, fetchTenantVehicles } from "@/lib/supabase/queries";
import { updateGlobalLeadStage } from "@/lib/crm/leads-store";
import {
  buildDealNumber,
  calculateDealFinancials,
  type DealStatus,
} from "@/lib/deals/calculations";
import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CreateDealSchema = z.object({
  dealershipId: z.string().uuid("Invalid dealership ID"),
  vehicleId: z.string().min(1, "Please select a vehicle"),
  leadId: z.string().optional(),
  status: z.enum(["quote", "deposit_taken", "settled"]).default("settled"),
  buyerName: z.string().trim().min(2, "Buyer name is required").max(120),
  buyerEmail: z.string().trim().email("Valid buyer email is required").or(z.literal("")).default(""),
  buyerPhone: z.string().trim().min(6, "Buyer phone is required").max(40),
  buyerAddress: z.string().trim().max(200).optional().default(""),
  discountDollars: z.number().min(0).max(500000).default(0),
  tradeInAllowanceDollars: z.number().min(0).max(500000).default(0),
  depositAppliedDollars: z.number().min(0).max(500000).default(0),
  gstScheme: z.enum(["margin_scheme", "full_taxable"]).default("margin_scheme"),
  paymentMethod: z
    .enum(["EFT / Bank Transfer", "Finance Settlement", "Card / Cash Deposit"])
    .default("EFT / Bank Transfer"),
  notes: z.string().trim().max(600).optional().default(""),
});

export type CreateDealInput = z.infer<typeof CreateDealSchema>;

export interface CreateDealResult {
  success: boolean;
  deal?: VehicleSaleLedgerItem;
  trackingUrl?: string;
  requiresManagerApproval?: boolean;
  error?: string;
}

export interface SellableVehicleOption {
  id: string;
  stockNumber: string;
  vin: string;
  year: number;
  make: string;
  model: string;
  variant?: string | null;
  totalPriceCents: number;
  availability: string;
  branchId: string;
}

/**
 * Fetches active (in_stock / under_offer) vehicles for the Deal & Invoice Builder dropdown.
 */
export async function fetchSellableVehiclesAction(
  dealershipId: string
): Promise<{ success: boolean; vehicles: SellableVehicleOption[] }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], dealershipId);
  if (!rbac.authorized) return { success: false, vehicles: [] };

  const { vehicles } = await fetchTenantVehicles(dealershipId);
  const sellable = vehicles
    .filter((v) => !v.deleted_at && v.availability !== "sold")
    .map((v) => ({
      id: v.id,
      stockNumber: v.stock_number,
      vin: v.vin,
      year: v.year,
      make: v.make,
      model: v.model,
      variant: v.variant,
      totalPriceCents: v.total_price_cents,
      availability: v.availability,
      branchId: v.branch_id,
    }));

  return { success: true, vehicles: sellable };
}

/**
 * Server Action: Create a Formal Quote, Record Holding Deposit (Under Offer),
 * or Settle a Vehicle Sale & Issue ATO-Compliant Tax Invoice.
 *
 * Enforces:
 * - Tenant RBAC (`requireTenantRole`)
 * - Per-staff discount caps (`checkStaffDiscountCap`)
 * - Server-derived cost basis from `vehicle_private` (never client-supplied)
 * - Automatic vehicle status transitions (`under_offer` / `sold` + unlisted)
 * - Automatic CRM lead progression (`negotiating` / `won`) + activity log
 */
export async function createDealAndInvoiceAction(
  rawInput: unknown
): Promise<CreateDealResult> {
  const parsed = CreateDealSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Please check the deal details.",
    };
  }

  const input = parsed.data;
  const rbac = await requireTenantRole(
    ["owner", "admin", "manager", "sales"],
    input.dealershipId
  );
  if (!rbac.authorized || !rbac.context) {
    return { success: false, error: rbac.error || "Unauthorized" };
  }

  const discountCents = Math.round(input.discountDollars * 100);
  const tradeInAllowanceCents = Math.round(input.tradeInAllowanceDollars * 100);
  const depositAppliedCents = Math.round(input.depositAppliedDollars * 100);

  const supabase = createServiceRoleClient() || (await createClient());
  const hasRealDb = Boolean(createServiceRoleClient() && process.env.NODE_ENV !== "test");

  // 1. Resolve vehicle + private cost basis server-side
  let vehicleRecord: {
    id: string;
    branch_id: string;
    stock_number: string;
    vin: string;
    year: number;
    make: string;
    model: string;
    total_price_cents: number;
  } | null = null;
  let purchaseCostCents = 0;
  let branchName = "Main Showroom";

  if (hasRealDb && UUID_REGEX.test(input.vehicleId)) {
    const { data: vRow } = await supabase
      .from("vehicles")
      .select("id, branch_id, stock_number, vin, year, make, model, total_price_cents")
      .eq("id", input.vehicleId)
      .eq("dealership_id", input.dealershipId)
      .maybeSingle();

    if (vRow) {
      vehicleRecord = {
        id: String(vRow.id),
        branch_id: String(vRow.branch_id),
        stock_number: String(vRow.stock_number),
        vin: String(vRow.vin),
        year: Number(vRow.year),
        make: String(vRow.make),
        model: String(vRow.model),
        total_price_cents: Number(vRow.total_price_cents),
      };

      const [{ data: priv }, { data: branch }] = await Promise.all([
        supabase
          .from("vehicle_private")
          .select("purchase_price_cents, reconditioning_cost_cents")
          .eq("vehicle_id", vRow.id)
          .eq("dealership_id", input.dealershipId)
          .maybeSingle(),
        supabase
          .from("branches")
          .select("name")
          .eq("id", vRow.branch_id)
          .maybeSingle(),
      ]);

      purchaseCostCents =
        Number(priv?.purchase_price_cents || 0) +
        Number(priv?.reconditioning_cost_cents || 0);
      if (branch?.name) branchName = String(branch.name);
    }
  } else {
    const { vehicles } = await fetchTenantVehicles(input.dealershipId);
    const match = vehicles.find((v) => v.id === input.vehicleId);
    if (match) {
      vehicleRecord = {
        id: match.id,
        branch_id: match.branch_id,
        stock_number: match.stock_number,
        vin: match.vin,
        year: match.year,
        make: match.make,
        model: match.model,
        total_price_cents: match.total_price_cents,
      };
      purchaseCostCents = Math.round(match.total_price_cents * 0.78);
    }
  }

  if (!vehicleRecord) {
    return { success: false, error: "Selected vehicle was not found in your inventory." };
  }

  // 2. Enforce Staff Discount Cap (Owner/Admin bypass; Sales/Manager checked against configured caps)
  if (discountCents > 0) {
    const members = await fetchTenantTeamMembers(input.dealershipId);
    const callerMember = members.find((m) => m.id === rbac.context?.userId);
    const capCheck = checkStaffDiscountCap({
      role: rbac.context.role,
      maxDiscountCents: callerMember?.maxDiscountCents,
      maxDiscountPct: callerMember?.maxDiscountPct,
      vehiclePriceCents: vehicleRecord.total_price_cents,
      proposedDiscountCents: discountCents,
    });

    if (!capCheck.allowed) {
      return {
        success: false,
        requiresManagerApproval: capCheck.requiresManagerApproval,
        error: capCheck.reason || "Discount exceeds your configured allowance. Manager approval required.",
      };
    }
  }

  // 3. Calculate ATO-compliant deal financials
  const financials = calculateDealFinancials({
    advertisedPriceCents: vehicleRecord.total_price_cents,
    discountCents,
    tradeInAllowanceCents,
    depositAppliedCents,
    purchaseCostCents,
    gstScheme: input.gstScheme,
  });

  // 4. Generate sequential deal/invoice number
  let seqNumber = Math.floor(1000 + (Date.now() % 8999));
  if (hasRealDb) {
    const { count } = await supabase
      .from("deals")
      .select("id", { count: "exact", head: true })
      .eq("dealership_id", input.dealershipId);
    if (typeof count === "number") {
      seqNumber = count + 1;
    }
  }
  const dealNumber = buildDealNumber(input.status as DealStatus, seqNumber);
  const saleDate = new Date().toISOString().slice(0, 10);
  const validLeadUuid = input.leadId && UUID_REGEX.test(input.leadId) ? input.leadId : null;
  const validBranchUuid = UUID_REGEX.test(vehicleRecord.branch_id) ? vehicleRecord.branch_id : null;
  const validVehicleUuid = UUID_REGEX.test(vehicleRecord.id) ? vehicleRecord.id : null;

  let persistedDealId = `deal-${Date.now()}`;

  // 5. Persist Deal + Synchronise Vehicle, Deposit, Lead, and Audit Log
  if (hasRealDb) {
    const { data: insertedDeal, error: dealErr } = await supabase
      .from("deals")
      .insert({
        dealership_id: input.dealershipId,
        branch_id: validBranchUuid,
        vehicle_id: validVehicleUuid,
        lead_id: validLeadUuid,
        salesperson_user_id: UUID_REGEX.test(rbac.context.userId) ? rbac.context.userId : null,
        deal_number: dealNumber,
        status: input.status,
        buyer_name: input.buyerName,
        buyer_email: input.buyerEmail || "",
        buyer_phone: input.buyerPhone,
        buyer_address: input.buyerAddress || "",
        vehicle_stock_number: vehicleRecord.stock_number,
        vin: vehicleRecord.vin,
        year: vehicleRecord.year,
        make: vehicleRecord.make,
        model: vehicleRecord.model,
        branch_name: branchName,
        advertised_price_cents: financials.advertisedPriceCents,
        discount_cents: financials.discountCents,
        total_price_cents: financials.salePriceCents,
        trade_in_allowance_cents: financials.tradeInAllowanceCents,
        deposit_applied_cents: financials.depositAppliedCents,
        purchase_cost_cents: financials.purchaseCostCents,
        gst_scheme: input.gstScheme,
        gst_payable_cents: financials.gstPayableCents,
        gross_margin_cents: financials.grossMarginCents,
        net_dealer_revenue_cents: financials.netDealerRevenueCents,
        payment_method: input.paymentMethod,
        discount_approved_by: discountCents > 0 ? rbac.context.userId || rbac.context.role : null,
        notes: input.notes || null,
        sale_date: saleDate,
      })
      .select("id")
      .single();

    if (dealErr) {
      return {
        success: false,
        error: `Failed to save deal (${dealErr.message}). Ensure the deals table migration is applied.`,
      };
    }

    if (insertedDeal?.id) {
      persistedDealId = String(insertedDeal.id);
    }

    // Update vehicle availability & publication status
    if (validVehicleUuid) {
      if (input.status === "settled") {
        await supabase
          .from("vehicles")
          .update({
            availability: "sold",
            publication_status: "archived",
            updated_at: new Date().toISOString(),
          })
          .eq("id", validVehicleUuid)
          .eq("dealership_id", input.dealershipId);
      } else if (input.status === "deposit_taken") {
        await supabase
          .from("vehicles")
          .update({
            availability: "under_offer",
            updated_at: new Date().toISOString(),
          })
          .eq("id", validVehicleUuid)
          .eq("dealership_id", input.dealershipId);
      }
    }

    // Record holding deposit in vehicle_deposits if deposit applied
    if (depositAppliedCents > 0) {
      await supabase.from("vehicle_deposits").insert({
        dealership_id: input.dealershipId,
        vehicle_id: validVehicleUuid,
        stock_number: vehicleRecord.stock_number,
        buyer_name: input.buyerName,
        buyer_phone: input.buyerPhone,
        amount_cents: depositAppliedCents,
        status: input.status === "settled" ? "applied_to_sale" : "held",
        acl_snapshot: {
          deal_number: dealNumber,
          advertised_price_cents: financials.advertisedPriceCents,
          negotiated_price_cents: financials.salePriceCents,
          captured_at: new Date().toISOString(),
        },
      });
    }

    // Progress CRM lead & log activity
    if (validLeadUuid) {
      const nextStage =
        input.status === "settled"
          ? "won"
          : input.status === "deposit_taken"
          ? "negotiating"
          : null;
      if (nextStage) {
        await supabase
          .from("leads")
          .update({ stage: nextStage, updated_at: new Date().toISOString() })
          .eq("id", validLeadUuid)
          .eq("dealership_id", input.dealershipId);
      }
      await supabase.from("lead_activities").insert({
        dealership_id: input.dealershipId,
        lead_id: validLeadUuid,
        user_id: UUID_REGEX.test(rbac.context.userId) ? rbac.context.userId : null,
        activity_type: "note",
        details: {
          note: `${dealNumber} (${input.status.replace(/_/g, " ")}) created for ${vehicleRecord.year} ${vehicleRecord.make} ${vehicleRecord.model} — Negotiated Drive-Away $${(financials.salePriceCents / 100).toLocaleString("en-AU")}`,
        },
      });
    }

    // Immutable audit log
    await supabase.from("audit_logs").insert({
      dealership_id: input.dealershipId,
      actor_user_id: UUID_REGEX.test(rbac.context.userId) ? rbac.context.userId : null,
      action: `deal.${input.status}`,
      entity_type: "deal",
      entity_id: persistedDealId,
      metadata: {
        deal_number: dealNumber,
        stock_number: vehicleRecord.stock_number,
        buyer_name: input.buyerName,
        sale_price_cents: financials.salePriceCents,
        discount_cents: financials.discountCents,
        gst_scheme: input.gstScheme,
      },
    });
  } else if (input.leadId && !UUID_REGEX.test(input.leadId)) {
    if (input.status === "settled") {
      updateGlobalLeadStage(input.leadId, "won");
    } else if (input.status === "deposit_taken") {
      updateGlobalLeadStage(input.leadId, "negotiating");
    }
  }

  for (const path of [
    "/admin",
    "/admin/inventory",
    "/admin/leads",
    "/admin/accounting",
    "/admin/discount-audit",
    "/admin/cash-flow",
  ]) {
    try {
      revalidatePath(path);
    } catch {
      // Non-blocking outside request context
    }
  }

  const dealLedgerItem: VehicleSaleLedgerItem = {
    id: persistedDealId,
    invoiceNumber: dealNumber,
    saleDate,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail || "buyer@dealership.com.au",
    buyerPhone: input.buyerPhone,
    buyerAddress: input.buyerAddress || "Australia",
    vehicleStockNumber: vehicleRecord.stock_number,
    vin: vehicleRecord.vin,
    year: vehicleRecord.year,
    make: vehicleRecord.make,
    model: vehicleRecord.model,
    purchasePriceCents: financials.purchaseCostCents,
    salePriceCents: financials.salePriceCents,
    grossMarginCents: financials.grossMarginCents,
    gstScheme: input.gstScheme,
    gstPayableCents: financials.gstPayableCents,
    netDealerRevenueCents: financials.netDealerRevenueCents,
    tradeInAllowanceCents: financials.tradeInAllowanceCents,
    depositAppliedCents: financials.depositAppliedCents,
    advertisedPriceCents: financials.advertisedPriceCents,
    discountCents: financials.discountCents,
    dealStatus: input.status,
    paymentMethod: input.paymentMethod,
    branchName,
  };

  return {
    success: true,
    deal: dealLedgerItem,
    trackingUrl: `/track/${encodeURIComponent(dealNumber)}`,
  };
}
