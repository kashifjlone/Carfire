import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";
import type { SalesCommissionItem } from "@/lib/accounting/finance-types";
import type { StaffMember } from "@/lib/types/team";

export interface DiscountAuditRow {
  invoiceNumber: string;
  saleDate: string;
  vehicleTitle: string;
  branchName: string;
  salePriceCents: number;
  tradeInAllowanceCents: number;
  grossMarginCents: number;
  marginPct: number;
  status: "healthy_margin" | "low_margin";
}

export interface SalespersonStatementRow {
  staffId: string;
  name: string;
  role: string;
  maxDiscountCents: number;
  maxDiscountPct: number;
  commissionRateBps: number;
  monthlySalaryCents: number;
  dealsCount: number;
  commissionsEarnedCents: number;
  commissionsPaidCents: number;
  totalMonthlyEstimateCents: number;
}

export function buildDiscountAuditRows(
  sales: VehicleSaleLedgerItem[]
): DiscountAuditRow[] {
  return sales.map((s) => {
    const marginPct =
      s.salePriceCents > 0
        ? Number(((s.grossMarginCents / s.salePriceCents) * 100).toFixed(1))
        : 0;
    return {
      invoiceNumber: s.invoiceNumber,
      saleDate: s.saleDate,
      vehicleTitle: `${s.year} ${s.make} ${s.model}`,
      branchName: s.branchName,
      salePriceCents: s.salePriceCents,
      tradeInAllowanceCents: s.tradeInAllowanceCents || 0,
      grossMarginCents: s.grossMarginCents,
      marginPct,
      status: marginPct < 8 ? "low_margin" : "healthy_margin",
    };
  });
}

export function buildSalespersonStatements(
  members: StaffMember[],
  commissions: SalesCommissionItem[]
): SalespersonStatementRow[] {
  return members.map((m) => {
    const matched = commissions.filter(
      (c) =>
        c.salespersonName.trim().toLowerCase() === m.name.trim().toLowerCase()
    );
    const commissionsEarnedCents = matched.reduce(
      (acc, c) => acc + c.commissionCents,
      0
    );
    const commissionsPaidCents = matched
      .filter((c) => c.status === "paid")
      .reduce((acc, c) => acc + c.commissionCents, 0);
    const monthlySalaryCents = m.monthlySalaryCents || 0;

    return {
      staffId: m.id,
      name: m.name,
      role: m.role,
      maxDiscountCents: m.maxDiscountCents || 0,
      maxDiscountPct: m.maxDiscountPct || 0,
      commissionRateBps: m.commissionRateBps || 0,
      monthlySalaryCents,
      dealsCount: matched.length,
      commissionsEarnedCents,
      commissionsPaidCents,
      totalMonthlyEstimateCents: monthlySalaryCents + commissionsEarnedCents,
    };
  });
}
