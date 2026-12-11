"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  Users,
  Clock,
  ShieldAlert,
  Car,
  ArrowRight,
  DollarSign,
  TrendingUp,
  Landmark,
  BadgePercent,
  BarChart3,
  CheckCircle2,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import { OnboardingChecklistPopup } from "@/components/admin/OnboardingChecklistPopup";

export interface ExecutiveDashboardProps {
  dealershipName: string;
  dataSource: "supabase" | "demo";
  workQueue: {
    newLeadsCount: number;
    ageingOver60Count: number;
    missingPpsrCount: number;
    draftVehiclesCount: number;
  };
  kpis: {
    activeInventoryCount: number;
    totalSalesCents: number;
    grossDealerProfitCents: number;
    totalExpensesCents: number;
    totalCommissionsCents: number;
    trueNetProfitCents: number;
    soldUnitsCount: number;
  };
  recentSales: Array<{
    invoiceNumber: string;
    label: string;
    salePriceCents: number;
    grossMarginCents: number;
    saleDate: string;
  }>;
  onboardingStatus: {
    hasLogoOrColor: boolean;
    hasBankDetails: boolean;
    hasVehicles: boolean;
    hasTeam: boolean;
  };
}

export function AdminExecutiveDashboard({
  dealershipName,
  dataSource,
  workQueue,
  kpis,
  recentSales,
  onboardingStatus,
}: ExecutiveDashboardProps) {
  const [hideFigures, setHideFigures] = useState(false);

  const maskOrMoney = (cents: number) => (hideFigures ? "••••••" : formatAud(cents));

  const maxChartCents = Math.max(
    1,
    kpis.totalSalesCents,
    kpis.grossDealerProfitCents,
    kpis.totalExpensesCents,
    kpis.trueNetProfitCents
  );

  const chartBars = [
    { label: "Total Sales", value: kpis.totalSalesCents, color: "bg-blue-600" },
    { label: "Gross Profit", value: kpis.grossDealerProfitCents, color: "bg-indigo-500" },
    { label: "Yard Expenses", value: kpis.totalExpensesCents, color: "bg-rose-500" },
    { label: "Commissions", value: kpis.totalCommissionsCents, color: "bg-amber-500" },
    { label: "True Net Profit", value: Math.max(0, kpis.trueNetProfitCents), color: "bg-emerald-600" },
  ];

  const queueCards = [
    {
      title: "New Leads to Contact",
      count: workQueue.newLeadsCount,
      detail: "Uncontacted buyer enquiries",
      href: "/admin/leads",
      action: "Open CRM",
      icon: Users,
      tone: "border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300",
    },
    {
      title: "Ageing Stock (60+ Days)",
      count: workQueue.ageingOver60Count,
      detail: "Vehicles needing price review",
      href: "/admin/inventory",
      action: "Review Ageing",
      icon: Clock,
      tone: "border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300",
    },
    {
      title: "Pending PPSR Check",
      count: workQueue.missingPpsrCount,
      detail: "Verify encumbered / written-off status",
      href: "/admin/inventory",
      action: "Verify Stock",
      icon: ShieldAlert,
      tone: "border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300",
    },
    {
      title: "Drafts / In Recon",
      count: workQueue.draftVehiclesCount,
      detail: "Ready to publish to storefront",
      href: "/admin/inventory",
      action: "Publish Stock",
      icon: Car,
      tone: "border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header + Showroom Privacy Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black tracking-tight">
              {dealershipName} — Executive Overview
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                dataSource === "supabase"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
              }`}
            >
              {dataSource === "supabase" ? "Live DB" : "Demo"}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Daily work queue, showroom-safe financial KPIs, and profit analytics.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <OnboardingChecklistPopup status={onboardingStatus} />

          <button
            type="button"
            onClick={() => setHideFigures((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition shadow-sm"
            title="Mask profit and revenue figures when customers are nearby"
          >
            {hideFigures ? (
              <>
                <Eye className="w-4 h-4 text-blue-600" />
                <span>Show Figures</span>
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4 text-slate-500" />
                <span>Privacy Mode</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Actionable Work Queue */}
      <section aria-label="Daily Work Queue" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
            Today&apos;s Work Queue
          </h2>
          <span className="text-[11px] text-slate-400">
            {kpis.activeInventoryCount} vehicles currently in inventory
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {queueCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                className={`rounded-2xl border p-4 transition hover:shadow-md flex flex-col justify-between gap-3 ${card.tone}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{card.title}</span>
                  <Icon className="w-4 h-4 shrink-0" />
                </div>
                <div className="text-3xl font-black">{card.count}</div>
                <div className="flex items-center justify-between text-[11px] opacity-85">
                  <span>{card.detail}</span>
                  <span className="inline-flex items-center gap-1 font-bold shrink-0">
                    {card.action} <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Financial KPI Cards (Mask-Protected in Privacy Mode) */}
      <section aria-label="Financial KPIs" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Vehicle Sales ({kpis.soldUnitsCount})</span>
            <DollarSign className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black mt-2">{maskOrMoney(kpis.totalSalesCents)}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Gross Dealer Profit</span>
            <TrendingUp className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black mt-2 text-indigo-600 dark:text-indigo-400">
            {maskOrMoney(kpis.grossDealerProfitCents)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Overheads &amp; Commissions</span>
            <BadgePercent className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black mt-2 text-rose-600 dark:text-rose-400">
            {maskOrMoney(kpis.totalExpensesCents + kpis.totalCommissionsCents)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>True Net Profit</span>
            <Landmark className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black mt-2 text-emerald-600 dark:text-emerald-400">
            {maskOrMoney(kpis.trueNetProfitCents)}
          </div>
        </div>
      </section>

      {/* Revenue / Expenses / Profit Visual Graph + Recent Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span>Revenue, Expenses &amp; Net Profit Breakdown</span>
            </div>
            <Link
              href="/admin/accounting"
              className="text-xs font-bold text-blue-600 hover:underline"
            >
              Open Full Ledger →
            </Link>
          </div>

          <div className="space-y-4">
            {chartBars.map((bar) => {
              const widthPct = Math.max(4, Math.round((bar.value / maxChartCents) * 100));
              return (
                <div key={bar.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-600 dark:text-slate-300">{bar.label}</span>
                    <span className="font-mono font-bold">{maskOrMoney(bar.value)}</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${bar.color}`}
                      style={{ width: `${hideFigures ? 25 : widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Recent Settled Sales</h3>
            <Link
              href="/admin/discount-audit"
              className="text-xs font-bold text-blue-600 hover:underline"
            >
              Discount Audit →
            </Link>
          </div>

          <div className="space-y-3">
            {recentSales.slice(0, 4).map((sale) => (
              <div
                key={sale.invoiceNumber}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">{sale.label}</div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {sale.invoiceNumber} • {sale.saleDate}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold">{maskOrMoney(sale.salePriceCents)}</div>
                  <div className="text-[10px] text-emerald-600 font-semibold inline-flex items-center gap-0.5">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Margin {maskOrMoney(sale.grossMarginCents)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
