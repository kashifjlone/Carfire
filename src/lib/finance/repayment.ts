export type RepaymentFrequency = "weekly" | "fortnightly" | "monthly";

export interface RepaymentInput {
  vehiclePriceCents: number;
  depositCents: number;
  annualInterestRatePct: number;
  termYears: number;
  balloonPct?: number;
  frequency: RepaymentFrequency;
}

export interface RepaymentEstimate {
  financedAmountCents: number;
  balloonAmountCents: number;
  repaymentPerPeriodCents: number;
  totalRepaymentsCents: number;
  totalInterestCents: number;
  periodsCount: number;
  frequency: RepaymentFrequency;
}

/**
 * Pure indicative finance repayment calculator (amortising loan with optional balloon residual).
 * Must always be displayed with an "Indicative estimate only" disclaimer (AGENTS.md Rule 3).
 */
export function calculateIndicativeRepayment(input: RepaymentInput): RepaymentEstimate {
  const vehiclePriceCents = Math.max(0, Math.round(input.vehiclePriceCents));
  const depositCents = Math.max(0, Math.min(vehiclePriceCents, Math.round(input.depositCents)));
  const financedAmountCents = Math.max(0, vehiclePriceCents - depositCents);
  const termYears = Math.max(1, Math.min(10, Math.round(input.termYears)));
  const balloonPct = Math.max(0, Math.min(50, input.balloonPct ?? 0));
  const balloonAmountCents = Math.round((financedAmountCents * balloonPct) / 100);

  const periodsPerYear =
    input.frequency === "weekly" ? 52 : input.frequency === "fortnightly" ? 26 : 12;
  const periodsCount = termYears * periodsPerYear;

  if (financedAmountCents === 0) {
    return {
      financedAmountCents: 0,
      balloonAmountCents: 0,
      repaymentPerPeriodCents: 0,
      totalRepaymentsCents: 0,
      totalInterestCents: 0,
      periodsCount,
      frequency: input.frequency,
    };
  }

  const annualRate = Math.max(0, input.annualInterestRatePct) / 100;
  const r = annualRate / periodsPerYear;

  let repaymentPerPeriodCents: number;
  if (r === 0) {
    repaymentPerPeriodCents = Math.round((financedAmountCents - balloonAmountCents) / periodsCount);
  } else {
    const pvFactor = Math.pow(1 + r, -periodsCount);
    const presentValueOfBalloon = balloonAmountCents * pvFactor;
    const amortisedPrincipal = Math.max(0, financedAmountCents - presentValueOfBalloon);
    const pmt = (amortisedPrincipal * r) / (1 - pvFactor);
    repaymentPerPeriodCents = Math.round(pmt);
  }

  const totalRepaymentsCents = repaymentPerPeriodCents * periodsCount + balloonAmountCents;
  const totalInterestCents = Math.max(0, totalRepaymentsCents - financedAmountCents);

  return {
    financedAmountCents,
    balloonAmountCents,
    repaymentPerPeriodCents,
    totalRepaymentsCents,
    totalInterestCents,
    periodsCount,
    frequency: input.frequency,
  };
}
