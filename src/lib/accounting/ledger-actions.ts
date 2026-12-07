"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import {
  calculateSalesCommissionCents,
  type AclVehicleSnapshot,
  type ExpenseCategory,
  type SalesCommissionItem,
  type VehicleDepositItem,
  type YardExpenseItem,
} from "./finance-types";

export interface FinanceOperationsData {
  expenses: YardExpenseItem[];
  deposits: VehicleDepositItem[];
  commissions: SalesCommissionItem[];
}

const AddExpenseSchema = z.object({
  dealershipId: z.string().min(1),
  category: z.enum(["rent", "floorplan_interest", "advertising", "detailing", "other"]),
  description: z.string().trim().min(2).max(160),
  amountDollars: z.number().positive(),
  expenseDate: z.string().min(8),
});

const RecordDepositSchema = z.object({
  dealershipId: z.string().min(1),
  stockNumber: z.string().trim().min(1),
  buyerName: z.string().trim().min(2).max(100),
  buyerPhone: z.string().trim().min(6).max(25),
  amountDollars: z.number().positive(),
});

const AddCommissionSchema = z.object({
  dealershipId: z.string().min(1),
  stockNumber: z.string().trim().min(1),
  salespersonName: z.string().trim().min(2).max(100),
  grossMarginDollars: z.number(),
  commissionRatePct: z.number().min(0).max(100),
});

async function readFallbackLedger(dealershipId: string): Promise<FinanceOperationsData> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { expenses: [], deposits: [], commissions: [] };
  }

  const { data: dealer } = await admin.from("dealerships").select("*").eq("id", dealershipId).maybeSingle();
  const flags = ((dealer as Record<string, unknown> | null)?.feature_flags || {}) as Record<string, unknown>;
  const ledger = (flags.finance_ledger || {}) as Partial<FinanceOperationsData>;

  return {
    expenses: Array.isArray(ledger.expenses) ? ledger.expenses : [],
    deposits: Array.isArray(ledger.deposits) ? ledger.deposits : [],
    commissions: Array.isArray(ledger.commissions) ? ledger.commissions : [],
  };
}

async function writeFallbackLedger(dealershipId: string, ledger: FinanceOperationsData): Promise<void> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return;

  const { data: dealer } = await admin.from("dealerships").select("*").eq("id", dealershipId).maybeSingle();
  const flags = ((dealer as Record<string, unknown> | null)?.feature_flags || {}) as Record<string, unknown>;
  await admin
    .from("dealerships")
    .update({ feature_flags: { ...flags, finance_ledger: ledger } })
    .eq("id", dealershipId);
}

export async function fetchFinanceOperationsAction(dealershipId: string): Promise<FinanceOperationsData> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { expenses: [], deposits: [], commissions: [] };
  }

  try {
    const [expRes, depRes, comRes] = await Promise.all([
      admin
        .from("yard_expenses")
        .select("*")
        .eq("dealership_id", dealershipId)
        .order("expense_date", { ascending: false }),
      admin
        .from("vehicle_deposits")
        .select("*")
        .eq("dealership_id", dealershipId)
        .order("created_at", { ascending: false }),
      admin
        .from("salesperson_commissions")
        .select("*")
        .eq("dealership_id", dealershipId)
        .order("created_at", { ascending: false }),
    ]);

    if (expRes.error || depRes.error || comRes.error) {
      return readFallbackLedger(dealershipId);
    }

    return {
      expenses: (expRes.data || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        category: r.category as ExpenseCategory,
        description: String(r.description),
        amountCents: Number(r.amount_cents || 0),
        expenseDate: String(r.expense_date),
      })),
      deposits: (depRes.data || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        vehicleId: r.vehicle_id ? String(r.vehicle_id) : null,
        stockNumber: String(r.stock_number),
        buyerName: String(r.buyer_name),
        buyerPhone: String(r.buyer_phone),
        amountCents: Number(r.amount_cents || 0),
        status: (r.status as VehicleDepositItem["status"]) || "held",
        refundReason: r.refund_reason ? String(r.refund_reason) : null,
        aclSnapshot: (r.acl_snapshot as AclVehicleSnapshot) || {
          totalPriceCents: 0,
          egcPriceCents: null,
          ppsrStatus: "not_checked",
          warrantyClass: "unwarranted",
          capturedAt: String(r.created_at),
        },
        createdAt: String(r.created_at),
      })),
      commissions: (comRes.data || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        stockNumber: String(r.stock_number),
        salespersonName: String(r.salesperson_name),
        grossMarginCents: Number(r.gross_margin_cents || 0),
        commissionRatePct: Number(r.commission_rate_pct || 0),
        commissionCents: Number(r.commission_cents || 0),
        status: (r.status as SalesCommissionItem["status"]) || "pending",
        createdAt: String(r.created_at),
      })),
    };
  } catch {
    return readFallbackLedger(dealershipId);
  }
}

export async function addYardExpenseAction(rawInput: unknown): Promise<{ success: boolean; error?: string }> {
  const parsed = AddExpenseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid expense payload" };
  }

  const d = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager"], d.dealershipId);
  if (!rbac.authorized) return { success: false, error: rbac.error || "Forbidden" };

  const amountCents = Math.round(d.amountDollars * 100);
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { error } = await admin.from("yard_expenses").insert({
      dealership_id: d.dealershipId,
      category: d.category,
      description: d.description,
      amount_cents: amountCents,
      expense_date: d.expenseDate,
    });

    if (error) {
      const ledger = await readFallbackLedger(d.dealershipId);
      ledger.expenses.unshift({
        id: `exp-${Date.now()}`,
        category: d.category,
        description: d.description,
        amountCents,
        expenseDate: d.expenseDate,
      });
      await writeFallbackLedger(d.dealershipId, ledger);
    }
  }

  try {
    revalidatePath("/admin/accounting");
  } catch {}
  return { success: true };
}

export async function recordVehicleDepositAction(rawInput: unknown): Promise<{ success: boolean; error?: string }> {
  const parsed = RecordDepositSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid deposit payload" };
  }

  const d = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], d.dealershipId);
  if (!rbac.authorized) return { success: false, error: rbac.error || "Forbidden" };

  const amountCents = Math.round(d.amountDollars * 100);
  const admin = createServiceRoleClient();

  if (admin && process.env.NODE_ENV !== "test") {
    // Capture immutable ACL s 48 & compliance snapshot from the vehicle record
    const { data: vehicle } = await admin
      .from("vehicles")
      .select("id, total_price_cents, egc_price_cents, ppsr_status, statutory_warranty_class")
      .eq("dealership_id", d.dealershipId)
      .ilike("stock_number", d.stockNumber)
      .maybeSingle();

    const aclSnapshot: AclVehicleSnapshot = {
      totalPriceCents: Number(vehicle?.total_price_cents || 0),
      egcPriceCents: vehicle?.egc_price_cents ? Number(vehicle.egc_price_cents) : null,
      ppsrStatus: String(vehicle?.ppsr_status || "not_checked"),
      warrantyClass: String(vehicle?.statutory_warranty_class || "unwarranted"),
      capturedAt: new Date().toISOString(),
    };

    if (vehicle?.id) {
      await admin
        .from("vehicles")
        .update({ availability: "under_offer" })
        .eq("id", vehicle.id)
        .eq("dealership_id", d.dealershipId);
    }

    const { error } = await admin.from("vehicle_deposits").insert({
      dealership_id: d.dealershipId,
      vehicle_id: vehicle?.id || null,
      stock_number: d.stockNumber.toUpperCase(),
      buyer_name: d.buyerName,
      buyer_phone: d.buyerPhone,
      amount_cents: amountCents,
      status: "held",
      acl_snapshot: aclSnapshot,
    });

    if (error) {
      const ledger = await readFallbackLedger(d.dealershipId);
      ledger.deposits.unshift({
        id: `dep-${Date.now()}`,
        vehicleId: vehicle?.id || null,
        stockNumber: d.stockNumber.toUpperCase(),
        buyerName: d.buyerName,
        buyerPhone: d.buyerPhone,
        amountCents,
        status: "held",
        aclSnapshot,
        createdAt: new Date().toISOString(),
      });
      await writeFallbackLedger(d.dealershipId, ledger);
    }
  }

  try {
    revalidatePath("/admin/accounting");
    revalidatePath("/admin/inventory");
  } catch {}
  return { success: true };
}

export async function updateDepositStatusAction(params: {
  dealershipId: string;
  depositId: string;
  status: "applied_to_sale" | "refunded";
  refundReason?: string;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) return { success: false, error: rbac.error || "Forbidden" };

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { error } = await admin
      .from("vehicle_deposits")
      .update({
        status: params.status,
        refund_reason: params.status === "refunded" ? params.refundReason || "Buyer cancelled" : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.depositId)
      .eq("dealership_id", params.dealershipId);

    if (error) {
      const ledger = await readFallbackLedger(params.dealershipId);
      ledger.deposits = ledger.deposits.map((dep) =>
        dep.id === params.depositId
          ? {
              ...dep,
              status: params.status,
              refundReason: params.status === "refunded" ? params.refundReason || "Buyer cancelled" : null,
            }
          : dep
      );
      await writeFallbackLedger(params.dealershipId, ledger);
    }
  }

  try {
    revalidatePath("/admin/accounting");
  } catch {}
  return { success: true };
}

export async function addSalesCommissionAction(rawInput: unknown): Promise<{ success: boolean; error?: string }> {
  const parsed = AddCommissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid commission payload" };
  }

  const d = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager"], d.dealershipId);
  if (!rbac.authorized) return { success: false, error: rbac.error || "Forbidden" };

  const grossMarginCents = Math.round(d.grossMarginDollars * 100);
  const commissionCents = calculateSalesCommissionCents(grossMarginCents, d.commissionRatePct);

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { error } = await admin.from("salesperson_commissions").insert({
      dealership_id: d.dealershipId,
      stock_number: d.stockNumber.toUpperCase(),
      salesperson_name: d.salespersonName,
      gross_margin_cents: grossMarginCents,
      commission_rate_pct: d.commissionRatePct,
      commission_cents: commissionCents,
      status: "pending",
    });

    if (error) {
      const ledger = await readFallbackLedger(d.dealershipId);
      ledger.commissions.unshift({
        id: `com-${Date.now()}`,
        stockNumber: d.stockNumber.toUpperCase(),
        salespersonName: d.salespersonName,
        grossMarginCents,
        commissionRatePct: d.commissionRatePct,
        commissionCents,
        status: "pending",
        createdAt: new Date().toISOString(),
      });
      await writeFallbackLedger(d.dealershipId, ledger);
    }
  }

  try {
    revalidatePath("/admin/accounting");
  } catch {}
  return { success: true };
}
