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
 * Interest-Free (0%) Instalment & Budgeting Calculator for storefront VDPs.
 * Enforces mandatory "Indicative estimate only" disclaimer (AGENTS.md Rule 3).
 */
export function RepaymentCalculator({
  vehiclePriceCents,
  vehicleTitle,
}: RepaymentCalculatorProps) {
  const vehiclePriceDollars = Math.round(vehiclePriceCents / 100);
  const defaultDeposit = Math.min(vehiclePriceDollars, Math.round(vehiclePriceDollars * 0.2));

  const [frequency, setFrequency] = useState<RepaymentFrequency>("monthly");
  const [depositDollars, setDepositDollars] = useState<number>(defaultDeposit);
  const [termYears, setTermYears] = useState<number>(3);

  const estimate = useMemo(
    () =>
      calculateIndicativeRepayment({
        vehiclePriceCents,
        depositCents: Math.round((depositDollars || 0) * 100),
        termYears,
        frequency,
      }),
    [vehiclePriceCents, depositDollars, termYears, frequency]
  );

  const periodLabel =
    frequency === "weekly" ? "/ week" : frequency === "fortnightly" ? "/ fortnight" : "/ month";

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
      {/* Header + Hero Indicative Instalment */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-slate-900 dark:text-slate-100">
                Instalment Plan Estimator
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                0% Interest-Free
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Divide the Drive-Away price of this {vehicleTitle} ({formatAud(vehiclePriceCents)}) with zero interest
            </p>
          </div>
        </div>

        <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 rounded-2xl px-4 py-2.5 text-left sm:text-right shrink-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Estimated Instalment (0% Interest)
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
          Instalment Frequency
        </span>
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
          {(["weekly", "fortnightly", "monthly"] as const).map((freq) => (
            <button
              key={freq}
              type="button"
              onClick={() => setFrequency(freq)}
              className={`px-3 py-1 rounded-lg capitalize transition ${
                frequency === freq
                  ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {freq}
            </button>
          ))}
        </div>
      </div>

      {/* Inputs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Upfront Deposit / Trade-In ($ AUD)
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
            Payment Duration
          </label>
          <select
            value={termYears}
            onChange={(e) => setTermYears(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
          >
            <option value={1}>12 Months (1 Year)</option>
            <option value={2}>24 Months (2 Years)</option>
            <option value={3}>36 Months (3 Years)</option>
            <option value={4}>48 Months (4 Years)</option>
            <option value={5}>60 Months (5 Years)</option>
          </select>
        </div>
      </div>

      {/* Breakdown Strip */}
      <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs">
        <div>
          <div className="text-[10px] text-slate-400 font-medium">Drive-Away Price</div>
          <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
            {formatAud(vehiclePriceCents)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 font-medium">Remaining Balance</div>
          <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
            {formatAud(estimate.financedAmountCents)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 font-medium">Total Interest</div>
          <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            $0 (0% • {estimate.periodsCount} payments)
          </div>
        </div>
      </div>

      {/* Mandatory Indicative Estimate Only Disclaimer (AGENTS.md Rule 3) */}
      <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Indicative estimate only.</strong> This calculator simply divides the remaining
          Drive-Away balance after your deposit across the selected number of instalments at 0%
          interest for budgeting purposes. It does not constitute a binding payment contract;
          instalment terms are subject to dealership approval.
        </p>
      </div>
    </div>
  );
}
