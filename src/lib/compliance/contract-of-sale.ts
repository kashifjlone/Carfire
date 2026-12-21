import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";

export type ContractJurisdiction = "NSW" | "VIC" | "QLD" | "SA" | "WA" | "TAS" | "ACT" | "NT";

export interface CoolingOffRule {
  state: ContractJurisdiction;
  legislation: string;
  coolingOffSummary: string;
  terminationFeeNote: string;
  hasStatutoryCoolingOff: boolean;
}

const COOLING_OFF_RULES: Record<ContractJurisdiction, CoolingOffRule> = {
  NSW: {
    state: "NSW",
    legislation: "Motor Dealers and Repairers Act 2013 (NSW)",
    coolingOffSummary:
      "1 business day cooling-off period applies only where finance is arranged through or by the dealer (unless waived in writing on the prescribed form).",
    terminationFeeNote:
      "Termination fee: $250 or 2% of the purchase price (whichever is lesser).",
    hasStatutoryCoolingOff: true,
  },
  VIC: {
    state: "VIC",
    legislation: "Motor Car Traders Act 1986 (Vic)",
    coolingOffSummary:
      "3 clear business days cooling-off period after signing the contract (waived if you take delivery of the vehicle during this period).",
    terminationFeeNote:
      "Termination fee: $400 or 2% of the purchase price (whichever is greater) for used vehicles.",
    hasStatutoryCoolingOff: true,
  },
  QLD: {
    state: "QLD",
    legislation: "Motor Dealers and Chattel Auctioneers Act 2014 (Qld)",
    coolingOffSummary:
      "1 business day cooling-off period applies to used vehicle purchases from a licensed motor dealer (ending 5:00 PM on the next business day).",
    terminationFeeNote:
      "Dealer may retain a non-refundable deposit of up to $100 if terminated within the cooling-off period.",
    hasStatutoryCoolingOff: true,
  },
  SA: {
    state: "SA",
    legislation: "Second-hand Vehicle Dealers Act 1995 (SA)",
    coolingOffSummary:
      "2 clear business days cooling-off period after signing (unless waived via the statutory waiver form).",
    terminationFeeNote:
      "Termination fee: up to $100 or 2% of the contract price (whichever is lesser).",
    hasStatutoryCoolingOff: true,
  },
  ACT: {
    state: "ACT",
    legislation: "Sale of Motor Vehicles Act 1977 (ACT)",
    coolingOffSummary:
      "3 clear business days cooling-off period after signing the contract (ends if you take delivery earlier).",
    terminationFeeNote:
      "Termination fee: $100 or 1% of the purchase price (whichever is greater).",
    hasStatutoryCoolingOff: true,
  },
  WA: {
    state: "WA",
    legislation: "Motor Vehicle Dealers Act 1973 (WA)",
    coolingOffSummary:
      "No statutory cooling-off period applies in Western Australia once a binding contract of sale is signed, unless specifically agreed in writing.",
    terminationFeeNote: "Refer to contract special conditions.",
    hasStatutoryCoolingOff: false,
  },
  TAS: {
    state: "TAS",
    legislation: "Motor Vehicle Traders Act 2011 (Tas)",
    coolingOffSummary:
      "No general statutory cooling-off period applies in Tasmania once the contract of sale is signed, unless expressly agreed in writing.",
    terminationFeeNote: "Refer to contract special conditions.",
    hasStatutoryCoolingOff: false,
  },
  NT: {
    state: "NT",
    legislation: "Consumer Affairs and Fair Trading Act 1990 (NT)",
    coolingOffSummary:
      "No general statutory cooling-off period applies in the Northern Territory unless agreed in writing.",
    terminationFeeNote: "Refer to contract special conditions.",
    hasStatutoryCoolingOff: false,
  },
};

export const ACL_CONSUMER_GUARANTEE_NOTICE =
  "Our goods come with guarantees that cannot be excluded under the Australian Consumer Law (Competition and Consumer Act 2010 (Cth)). You are entitled to a replacement or refund for a major failure and compensation for any other reasonably foreseeable loss or damage. You are also entitled to have the goods repaired or replaced if the goods fail to be of acceptable quality and the failure does not amount to a major failure.";

export const DEFAULT_HANDOVER_CHECKLIST = [
  { id: "keys", label: "Vehicle keys & remotes handed over (count confirmed)" },
  { id: "books", label: "Owner's manual, logbook & service history provided" },
  { id: "ppsr", label: "Verified PPSR clear title certificate supplied to purchaser" },
  { id: "warranty", label: "Statutory dealer warranty / Form 5 notice supplied" },
  { id: "rego", label: "Registration transfer / notice of disposal completed & signed" },
  { id: "inspection", label: "Final odometer reading & exterior/interior condition inspected & accepted" },
] as const;

export function getCoolingOffRule(state: ContractJurisdiction): CoolingOffRule {
  return COOLING_OFF_RULES[state] || COOLING_OFF_RULES.NSW;
}

export interface ContractFinancialSummary {
  agreedDriveAwayCents: number;
  discountCents: number;
  tradeInAllowanceCents: number;
  depositPaidCents: number;
  netBalanceDueCents: number;
  gstIncludedCents: number;
}

export function buildContractFinancialSummary(sale: VehicleSaleLedgerItem): ContractFinancialSummary {
  const agreedDriveAwayCents = Math.max(0, sale.salePriceCents);
  const discountCents = Math.max(0, sale.discountCents || 0);
  const tradeInAllowanceCents = Math.max(0, sale.tradeInAllowanceCents || 0);
  const depositPaidCents = Math.max(0, sale.depositAppliedCents || 0);
  const netBalanceDueCents = Math.max(
    0,
    agreedDriveAwayCents - tradeInAllowanceCents - depositPaidCents
  );

  return {
    agreedDriveAwayCents,
    discountCents,
    tradeInAllowanceCents,
    depositPaidCents,
    netBalanceDueCents,
    gstIncludedCents: Math.max(0, sale.gstPayableCents),
  };
}
