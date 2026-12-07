export type ExpenseCategory = "rent" | "floorplan_interest" | "advertising" | "detailing" | "other";

export interface YardExpenseItem {
  id: string;
  category: ExpenseCategory;
  description: string;
  amountCents: number;
  expenseDate: string;
}

export interface AclVehicleSnapshot {
  totalPriceCents: number;
  egcPriceCents: number | null;
  ppsrStatus: string;
  warrantyClass: string;
  capturedAt: string;
}

export interface VehicleDepositItem {
  id: string;
  vehicleId: string | null;
  stockNumber: string;
  buyerName: string;
  buyerPhone: string;
  amountCents: number;
  status: "held" | "applied_to_sale" | "refunded";
  refundReason?: string | null;
  aclSnapshot: AclVehicleSnapshot;
  createdAt: string;
}

export interface SalesCommissionItem {
  id: string;
  stockNumber: string;
  salespersonName: string;
  grossMarginCents: number;
  commissionRatePct: number;
  commissionCents: number;
  status: "pending" | "paid";
  createdAt: string;
}

export function calculateSalesCommissionCents(grossMarginCents: number, ratePct: number): number {
  if (grossMarginCents <= 0 || ratePct <= 0) return 0;
  return Math.round((grossMarginCents * ratePct) / 100);
}

export function calculateTrueNetProfitCents(params: {
  grossDealerProfitCents: number;
  totalExpensesCents: number;
  totalCommissionsCents: number;
}): number {
  return params.grossDealerProfitCents - params.totalExpensesCents - params.totalCommissionsCents;
}
