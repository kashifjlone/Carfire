import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";
import type {
  SalesCommissionItem,
  VehicleDepositItem,
  YardExpenseItem,
} from "@/lib/accounting/finance-types";

export type CashFlowEntryType =
  | "vehicle_sale"
  | "holding_deposit"
  | "yard_expense"
  | "staff_commission";

export interface CashFlowEntry {
  id: string;
  date: string;
  type: CashFlowEntryType;
  typeLabel: string;
  description: string;
  reference: string;
  inflowCents: number;
  outflowCents: number;
  runningBalanceCents: number;
}

export interface CashFlowSummary {
  entries: CashFlowEntry[];
  totalInflowCents: number;
  totalOutflowCents: number;
  netCashFlowCents: number;
}

export function buildCashFlowEntries(input: {
  sales: VehicleSaleLedgerItem[];
  deposits: VehicleDepositItem[];
  expenses: YardExpenseItem[];
  commissions: SalesCommissionItem[];
}): CashFlowSummary {
  const raw: Array<Omit<CashFlowEntry, "runningBalanceCents">> = [];

  for (const s of input.sales) {
    const netIn = Math.max(0, s.salePriceCents - (s.tradeInAllowanceCents || 0));
    raw.push({
      id: `sale-${s.id}`,
      date: s.saleDate,
      type: "vehicle_sale",
      typeLabel: "Vehicle Sale",
      description: `${s.year} ${s.make} ${s.model} — ${s.buyerName}`,
      reference: s.invoiceNumber,
      inflowCents: netIn,
      outflowCents: 0,
    });
  }

  for (const d of input.deposits) {
    if (d.status === "refunded") continue;
    raw.push({
      id: `dep-${d.id}`,
      date: d.createdAt.slice(0, 10),
      type: "holding_deposit",
      typeLabel: "Holding Deposit",
      description: `Deposit from ${d.buyerName}`,
      reference: d.stockNumber,
      inflowCents: d.amountCents,
      outflowCents: 0,
    });
  }

  for (const e of input.expenses) {
    raw.push({
      id: `exp-${e.id}`,
      date: e.expenseDate,
      type: "yard_expense",
      typeLabel: "Yard Expense",
      description: e.description,
      reference: e.category,
      inflowCents: 0,
      outflowCents: e.amountCents,
    });
  }

  for (const c of input.commissions) {
    if (c.status !== "paid") continue;
    raw.push({
      id: `comm-${c.id}`,
      date: c.createdAt.slice(0, 10),
      type: "staff_commission",
      typeLabel: "Staff Commission",
      description: `Commission — ${c.salespersonName}`,
      reference: c.stockNumber,
      inflowCents: 0,
      outflowCents: c.commissionCents,
    });
  }

  raw.sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  let totalInflowCents = 0;
  let totalOutflowCents = 0;

  const entries: CashFlowEntry[] = raw.map((item) => {
    totalInflowCents += item.inflowCents;
    totalOutflowCents += item.outflowCents;
    running += item.inflowCents - item.outflowCents;
    return {
      ...item,
      runningBalanceCents: running,
    };
  });

  return {
    entries,
    totalInflowCents,
    totalOutflowCents,
    netCashFlowCents: totalInflowCents - totalOutflowCents,
  };
}

function csvEscape(val: string | number): string {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportCashFlowCsv(entries: CashFlowEntry[]): string {
  const header = [
    "Date",
    "Type",
    "Description",
    "Reference",
    "Inflow (AUD)",
    "Outflow (AUD)",
    "Running Balance (AUD)",
  ].join(",");

  const rows = entries.map((e) =>
    [
      csvEscape(e.date),
      csvEscape(e.typeLabel),
      csvEscape(e.description),
      csvEscape(e.reference),
      (e.inflowCents / 100).toFixed(2),
      (e.outflowCents / 100).toFixed(2),
      (e.runningBalanceCents / 100).toFixed(2),
    ].join(",")
  );

  return [header, ...rows].join("\n");
}
