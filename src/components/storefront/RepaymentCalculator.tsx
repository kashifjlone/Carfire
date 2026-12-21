"use client";

import React, { useMemo, useState } from "react";
import { Calculator, Info } from "lucide-react";
import { formatAud } from "@/lib/utils";
import {
  calculateIndicativeRepayment,
  type RepaymentFrequency,
} from "@/lib/finance/repayment";

interface RepaymentCalculatorProps {
  vehiclePriceCents: number;
  vehicleTitle: string;
}

/**
 * Interactive Indicative Finance Repayment Calculator for storefront VDPs.
 * Enforces mandatory "Indicative estimate only" disclaimer (AGENTS.md Rule 3).
 */
export function RepaymentCalculator({
  vehiclePriceCents,
  vehicleTitle,
}: RepaymentCalculatorProps) {
  const vehiclePriceDollars = Math.round(vehiclePriceCents / 100);
  const defaultDeposit = Math.min(vehiclePriceDollars, Math.round(vehiclePriceDollars * 0.1));

  const [frequency, setFrequency] = useState<RepaymentFrequency>("weekly");
  const [depositDollars, setDepositDollars] = useState<number>(defaultDeposit);
  const [termYears, setTermYears] = useState<number>(5);
  const [interestRatePct, setInterestRatePct] = useState<number>(8.99);
  const [balloonPct, setBalloonPct] = useState<number>(0);

  const estimate = useMemo(
    () =>
      calculateIndicativeRepayment({
        vehiclePriceCents,
        depositCents: Math.round((depositDollars || 0) * 100),
        annualInterestRatePct: interestRatePct || 0,
        termYears,
        balloonPct,
        frequency,
      }),
    [vehiclePriceCents, depositDollars, interestRatePct, termYears, balloonPct, frequency]
  );

  const periodLabel =
    frequency === "weekly" ? "/ week" : frequency === "fortnightly" ? "/ fortnight" : "/ month";

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
      {/* Header + Hero Indicative Repayment */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-slate-900 dark:text-slate-100">
              Indicative Repayment Calculator
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Estimate repayments on this {vehicleTitle} ({formatAud(vehiclePriceCents)} Drive Away)
            </p>
          </div>
        </div>

        <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 rounded-2xl px-4 py-2.5 text-left sm:text-right shrink-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Estimated Repayment
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums leading-tight">
            {formatAud(estimate.repaymentPerPeriodCents)}{" "}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {periodLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Frequency Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
          Repayment Frequency
        </span>
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
          {(["weekly", "fortnightly", "monthly"] as const).map((freq) => (
            <button
              key={freq}
              type="button"
              onClick={() => setFrequency(freq)}
              className={`px-3 py-1 rounded-lg capitalize transition ${
                frequency === freq
                  ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {freq}
            </button>
          ))}
        </div>
      </div>

      {/* Inputs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Deposit / Trade-In ($ AUD)
          </label>
          <input
            type="number"
            min={0}
            max={vehiclePriceDollars}
            step={500}
            value={depositDollars}
            onChange={(e) =>
              setDepositDollars(
                Math.max(0, Math.min(vehiclePriceDollars, Number(e.target.value) || 0))
              )
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Loan Term
          </label>
          <select
            value={termYears}
            onChange={(e) => setTermYears(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
          >
            <option value={3}>3 Years</option>
            <option value={4}>4 Years</option>
            <option value={5}>5 Years</option>
            <option value={7}>7 Years</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Indicative Rate (% p.a.)
          </label>
          <input
            type="number"
            min={0}
            max={25}
            step={0.25}
            value={interestRatePct}
            onChange={(e) =>
              setInterestRatePct(Math.max(0, Math.min(25, Number(e.target.value) || 0)))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Balloon / Residual
          </label>
          <select
            value={balloonPct}
            onChange={(e) => setBalloonPct(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
          >
            <option value={0}>0% (No Balloon)</option>
            <option value={10}>10% Residual</option>
            <option value={20}>20% Residual</option>
            <option value={30}>30% Residual</option>
          </select>
        </div>
      </div>

      {/* Breakdown Strip */}
      <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs">
        <div>
          <div className="text-[10px] text-slate-400 font-medium">Amount Financed</div>
          <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
            {formatAud(estimate.financedAmountCents)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 font-medium">Balloon Amount</div>
          <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
            {formatAud(estimate.balloonAmountCents)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 font-medium">Est. Total Interest</div>
          <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
            {formatAud(estimate.totalInterestCents)}
          </div>
        </div>
      </div>

      {/* Mandatory Indicative Estimate Only Disclaimer (AGENTS.md Rule 3) */}
      <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Indicative estimate only.</strong> This calculator provides a general guide based on
          your inputs and does not constitute a finance quote, offer of credit, or pre-approval.
          Actual repayments, fees, comparison rates, and eligibility depend on individual lender
          assessment and Australian credit licence criteria.
        </p>
      </div>
    </div>
  );
}
