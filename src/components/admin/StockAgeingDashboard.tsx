"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  AlertTriangle,
  DollarSign,
  TrendingDown,
  ArrowRight,
  Flame,
  CheckCircle2,
  Eye,
} from "lucide-react";
import type { Vehicle } from "@/lib/types/inventory";
import { buildStockAgeingReport, type AgeingBucket } from "@/lib/reports/ageing";
import { formatAud } from "@/lib/utils";

interface StockAgeingDashboardProps {
  vehicles: Vehicle[];
  privateCostMap: Record<string, number>;
}

const BUCKET_STYLES: Record<
  AgeingBucket,
  { badge: string; bar: string; dot: string; shortLabel: string }
> = {
  fresh: {
    badge: "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
    shortLabel: "0–30d Fresh",
  },
  watch: {
    badge: "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    bar: "bg-amber-500",
    dot: "bg-amber-500",
    shortLabel: "31–45d Watch",
  },
  aged: {
    badge: "bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800",
    bar: "bg-orange-500",
    dot: "bg-orange-500",
    shortLabel: "46–60d Aged",
  },
  critical: {
    badge: "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
    bar: "bg-rose-600",
    dot: "bg-rose-600",
    shortLabel: "61+d Critical",
  },
};

export function StockAgeingDashboard({ vehicles, privateCostMap }: StockAgeingDashboardProps) {
  const [selectedBucket, setSelectedBucket] = useState<AgeingBucket | "all">("all");

  const report = useMemo(
    () => buildStockAgeingReport(vehicles, privateCostMap),
    [vehicles, privateCostMap]
  );

  const filteredItems = useMemo(() => {
    if (selectedBucket === "all") return report.items;
    return report.items.filter((item) => item.bucket === selectedBucket);
  }, [report.items, selectedBucket]);

  const { summary } = report;

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Avg Days in Yard
            </span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-3xl font-black mt-2 text-slate-900 dark:text-slate-100">
            {summary.averageDaysInYard} <span className="text-sm font-semibold text-slate-400">days</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {summary.averageDaysInYard <= 35 ? (
              <span className="text-emerald-600 font-semibold">Healthy turn (&lt;35d target)</span>
            ) : (
              <span className="text-amber-600 font-semibold">Above 35-day turn benchmark</span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Capital Locked (Cost)
            </span>
            <DollarSign className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-3xl font-black mt-2 text-slate-900 dark:text-slate-100">
            {formatAud(summary.totalCapitalLockedCents)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Retail value: {formatAud(summary.totalRetailValueCents)} ({summary.totalActiveVehicles} units)
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Accrued Holding Cost
            </span>
            <TrendingDown className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-3xl font-black mt-2 text-amber-600 dark:text-amber-400">
            {formatAud(summary.totalAccruedHoldingCostCents)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Est. 8.5% p.a. floorplan + A$6.50/day lot overhead
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Aged &gt;30d / Critical
            </span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-3xl font-black mt-2 text-rose-600 dark:text-rose-400">
            {summary.agedOver30Count}{" "}
            <span className="text-sm font-semibold text-slate-400">
              ({summary.criticalOver60Count} critical 61+d)
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Vehicles requiring price review or wholesale exit
          </div>
        </div>
      </div>

      {/* Visual Ageing Bucket Distribution & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-base">Yard Stock Velocity Breakdown</h2>
            <p className="text-xs text-slate-500">
              Filter inventory by days-in-yard thresholds to protect gross margin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedBucket("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                selectedBucket === "all"
                  ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
              }`}
            >
              All Stock ({summary.totalActiveVehicles})
            </button>
            {summary.bucketDistribution.map((stat) => {
              const style = BUCKET_STYLES[stat.bucket];
              const active = selectedBucket === stat.bucket;
              return (
                <button
                  key={stat.bucket}
                  onClick={() => setSelectedBucket(stat.bucket)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border inline-flex items-center gap-1.5 ${
                    active
                      ? style.badge + " ring-2 ring-offset-1 ring-slate-400"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                  <span>
                    {style.shortLabel} ({stat.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stacked Velocity Progress Bar */}
        <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
          {summary.bucketDistribution.map((stat) =>
            stat.percentage > 0 ? (
              <div
                key={stat.bucket}
                style={{ width: `${stat.percentage}%` }}
                className={`${BUCKET_STYLES[stat.bucket].bar} transition-all duration-300`}
                title={`${stat.label}: ${stat.count} vehicles (${stat.percentage}%)`}
              />
            ) : null
          )}
        </div>
      </div>

      {/* Actionable Ageing Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Vehicle & Stock #</th>
                <th className="py-3.5 px-4">Days in Yard</th>
                <th className="py-3.5 px-4">Drive Away Price</th>
                <th className="py-3.5 px-4">Capital Locked</th>
                <th className="py-3.5 px-4">Holding Cost</th>
                <th className="py-3.5 px-4">Recommended Action</th>
                <th className="py-3.5 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredItems.map((item) => {
                const { vehicle } = item;
                const style = BUCKET_STYLES[item.bucket];
                return (
                  <tr
                    key={vehicle.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-4 px-4">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {vehicle.year} {vehicle.make} {vehicle.model}
                      </div>
                      <div className="text-xs text-slate-500">
                        Stock #{vehicle.stock_number} •{" "}
                        <span className="capitalize">{vehicle.publication_status}</span>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border ${style.badge}`}
                      >
                        {item.bucket === "critical" ? (
                          <Flame className="w-3.5 h-3.5" />
                        ) : item.bucket === "fresh" ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        <span>{item.daysInYard} days</span>
                      </span>
                    </td>

                    <td className="py-4 px-4 font-bold text-blue-600 dark:text-blue-400">
                      {formatAud(vehicle.total_price_cents)}
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {formatAud(item.capitalLockedCents)}
                      </div>
                      <div className="text-[10px] text-slate-400 uppercase">
                        {item.costSource === "private_cost" ? "Private Cost" : "Est. Wholesale"}
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-semibold text-amber-600 dark:text-amber-400">
                        {formatAud(item.accruedHoldingCostCents)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatAud(item.dailyHoldingCostCents)}/day
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {item.recommendedAction}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-right">
                      <Link
                        href="/admin/inventory"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 hover:text-blue-600 text-xs font-semibold transition"
                      >
                        <span>Review</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                );
              })}

              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    No vehicles match this ageing bucket.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
