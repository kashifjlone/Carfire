export type RepaymentFrequency = "weekly" | "fortnightly" | "monthly";

export interface RepaymentInput {
  vehiclePriceCents: number;
  depositCents: number;
  termYears: number;
  frequency: RepaymentFrequency;
}

export interface RepaymentEstimate {
  financedAmountCents: number;
  repaymentPerPeriodCents: number;
  totalRepaymentsCents: number;
  totalInterestCents: 0;
  periodsCount: number;
  frequency: RepaymentFrequency;
}

/**
 * Pure interest-free (0% riba/interest) instalment estimator.
 * Splits the remaining Drive-Away balance (after deposit/trade-in) evenly across periods.
 * Must always be displayed with an "Indicative estimate only" disclaimer (AGENTS.md Rule 3).
 */
export function calculateIndicativeRepayment(input: RepaymentInput): RepaymentEstimate {
  const vehiclePriceCents = Math.max(0, Math.round(input.vehiclePriceCents));
  const depositCents = Math.max(0, Math.min(vehiclePriceCents, Math.round(input.depositCents)));
  const financedAmountCents = Math.max(0, vehiclePriceCents - depositCents);
  const termYears = Math.max(1, Math.min(7, Math.round(input.termYears)));

  const periodsPerYear =
    input.frequency === "weekly" ? 52 : input.frequency === "fortnightly" ? 26 : 12;
  const periodsCount = termYears * periodsPerYear;

  if (financedAmountCents === 0) {
    return {
      financedAmountCents: 0,
      repaymentPerPeriodCents: 0,
      totalRepaymentsCents: 0,
      totalInterestCents: 0,
      periodsCount,
      frequency: input.frequency,
    };
  }

  const repaymentPerPeriodCents = Math.round(financedAmountCents / periodsCount);

  return {
    financedAmountCents,
    repaymentPerPeriodCents,
    totalRepaymentsCents: financedAmountCents,
    totalInterestCents: 0,
    periodsCount,
    frequency: input.frequency,
  };
}
