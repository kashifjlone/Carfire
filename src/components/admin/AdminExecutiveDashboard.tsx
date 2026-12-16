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
  Plus,
  QrCode,
  Globe,
  Megaphone,
  Building2,
  CreditCard,
  ExternalLink,
  Palette,
  Gauge,
  ShieldCheck,
} from "lucide-react";
import { formatAud, formatKm } from "@/lib/utils";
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
    publishedCount: number;
    newVehiclesCount: number;
    usedVehiclesCount: number;
    underOfferCount: number;
    totalRetailStockValueCents: number;
    totalSalesCents: number;
    grossDealerProfitCents: number;
    totalExpensesCents: number;
    totalCommissionsCents: number;
    trueNetProfitCents: number;
    soldUnitsCount: number;
  };
  inventoryInsights: {
    ageingBuckets: {
      fresh: number;
      watch: number;
      aged: number;
      critical: number;
    };
    bodyBreakdown: Array<{ bodyType: string; count: number }>;
    yardPreview: Array<{
      id: string;
      slug: string;
      stockNumber: string;
      title: string;
      condition: "new" | "used";
      bodyType: string;
      odometerKm: number;
      totalPriceCents: number;
      daysInYard: number;
      publicationStatus: string;
      ppsrStatus: string;
    }>;
  };
  leadsFunnel: {
    total: number;
    newCount: number;
    contactedCount: number;
    negotiationCount: number;
    wonCount: number;
  };
  recentLeads: Array<{
    id: string;
    name: string;
    phone: string;
    vehicleTitle: string;
    stage: string;
    createdAt: string;
  }>;
  recentSales: Array<{
    invoiceNumber: string;
    label: string;
    salePriceCents: number;
    grossMarginCents: number;
    saleDate: string;
  }>;
  platformStatus: {
    planName: string;
    maxVehicles: number;
    activeBranchesCount: number;
    maxBranches: number;
    staffCount: number;
    primaryDomain: string | null;
    hasMetaPixel: boolean;
    hasGoogleTag: boolean;
  };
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
  inventoryInsights,
  leadsFunnel,
  recentLeads,
  recentSales,
  platformStatus,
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
      tone: "border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300",
    },
    {
      title: "Ageing Stock (60+ Days)",
      count: workQueue.ageingOver60Count,
      detail: "Vehicles needing price review",
      href: "/admin/inventory",
      action: "Review Ageing",
      icon: Clock,
      tone: "border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300",
    },
    {
      title: "Pending PPSR Check",
      count: workQueue.missingPpsrCount,
      detail: "Verify encumbered / written-off status",
      href: "/admin/inventory",
      action: "Verify Stock",
      icon: ShieldAlert,
      tone: "border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300",
    },
    {
      title: "Drafts / In Recon",
      count: workQueue.draftVehiclesCount,
      detail: "Ready to publish to storefront",
      href: "/admin/inventory",
      action: "Publish Stock",
      icon: Car,
      tone: "border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300",
    },
  ];

  const quickActions = [
    { href: "/admin/inventory", label: "Manage Inventory", icon: Plus, tone: "bg-blue-600 text-white hover:bg-blue-700" },
    { href: "/admin/leads", label: "Leads & CRM", icon: Users, tone: "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" },
    { href: "/admin/marketing/window-cards", label: "Print Windscreen Cards", icon: QrCode, tone: "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" },
    { href: "/admin/marketing/social", label: "Social & FB Ads", icon: Megaphone, tone: "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" },
    { href: "/admin/settings", label: "Branding & Pixel", icon: Palette, tone: "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" },
  ];

  const totalActive = Math.max(1, kpis.activeInventoryCount);
  const { ageingBuckets, bodyBreakdown, yardPreview } = inventoryInsights;

  return (
    <div className="space-y-7">
      {/* Executive Welcome Header */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950 text-white p-6 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {dealershipName}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                dataSource === "supabase"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                  : "bg-white/10 text-slate-200 border border-white/15"
              }`}
            >
              {dataSource === "supabase" ? "Live DB" : "Demo"}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-500/20 text-blue-200 border border-blue-400/30">
              {platformStatus.planName} Plan
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Dealership command center — track yard stock, ageing, buyer leads, profit margins, and marketing channels in one view.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <OnboardingChecklistPopup status={onboardingStatus} />

          <Link
            href="/storefront"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-cyan-300" />
            <span>Live Website</span>
          </Link>

          <button
            type="button"
            onClick={() => setHideFigures((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition shadow-sm"
            title="Mask profit and revenue figures when customers are nearby"
          >
            {hideFigures ? (
              <>
                <Eye className="w-4 h-4 text-blue-600" />
                <span>Show Figures</span>
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4 text-slate-600" />
                <span>Privacy Mode</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        {quickActions.map((qa) => {
          const Icon = qa.icon;
          return (
            <Link
              key={qa.href}
              href={qa.href}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition shadow-sm ${qa.tone}`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{qa.label}</span>
            </Link>
          );
        })}
      </div>

      {/* 1. Inventory, Yards & Drive-Away Stock Value (First Section) */}
      <section
        aria-label="Inventory & Yard Health"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight">Inventory, Yards &amp; Stock Value</h2>
              <p className="text-xs text-slate-500">
                Active yards, total inventory count, and total stock value at ACL drive-away pricing.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/marketing/window-cards"
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition inline-flex items-center gap-1.5"
            >
              <QrCode className="w-3.5 h-3.5 text-cyan-600" />
              <span>Print Cards</span>
            </Link>
            <Link
              href="/admin/inventory"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5 shadow-sm"
            >
              <span>Open Full Inventory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Top 6 Inventory & Yards Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 text-xs">
          <Link
            href="/admin/branches"
            className="p-4 rounded-2xl bg-cyan-50/70 dark:bg-cyan-950/20 border border-cyan-100 dark:border-cyan-900/50 hover:border-cyan-400 transition"
          >
            <div className="text-cyan-800 dark:text-cyan-300 font-semibold flex items-center justify-between">
              <span>Yards / Branches</span>
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <div className="text-2xl font-black mt-1 text-cyan-900 dark:text-cyan-200">
              {platformStatus.activeBranchesCount}
            </div>
            <div className="text-[11px] text-cyan-700/80 dark:text-cyan-300/80 mt-0.5">
              Max {platformStatus.maxBranches} on plan
            </div>
          </Link>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-slate-500 font-semibold">Total Inventory</div>
            <div className="text-2xl font-black mt-1">{kpis.activeInventoryCount}</div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">
              {kpis.publishedCount} published online
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50">
            <div className="text-blue-700 dark:text-blue-300 font-semibold">Drive-Away Value</div>
            <div className="text-xl font-black mt-1 truncate text-blue-700 dark:text-blue-300">
              {maskOrMoney(kpis.totalRetailStockValueCents)}
            </div>
            <div className="text-[11px] text-blue-600/80 dark:text-blue-300/80 mt-0.5">Total yard worth</div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50">
            <div className="text-emerald-700 dark:text-emerald-300 font-semibold">New Vehicles</div>
            <div className="text-2xl font-black mt-1 text-emerald-700 dark:text-emerald-300">
              {kpis.newVehiclesCount}
            </div>
            <div className="text-[11px] text-emerald-600/80 mt-0.5">Brand-new stock</div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-slate-600 dark:text-slate-300 font-semibold">Used Vehicles</div>
            <div className="text-2xl font-black mt-1">{kpis.usedVehiclesCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Pre-owned stock</div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/50">
            <div className="text-amber-700 dark:text-amber-300 font-semibold">Under Offer / Draft</div>
            <div className="text-2xl font-black mt-1 text-amber-700 dark:text-amber-300">
              {kpis.underOfferCount} / {workQueue.draftVehiclesCount}
            </div>
            <div className="text-[11px] text-amber-700/80 mt-0.5">Pending / in recon</div>
          </div>
        </div>

        {/* Ageing Bar + Body Types + Live Yard Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-1">
          {/* Left: Yard Ageing + Body Mix */}
          <div className="space-y-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Stock Ageing Distribution</span>
                <span className="text-slate-400 font-normal">{kpis.activeInventoryCount} active</span>
              </div>

              <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full"
                  style={{ width: `${(ageingBuckets.fresh / totalActive) * 100}%` }}
                  title={`0-30d Fresh: ${ageingBuckets.fresh}`}
                />
                <div
                  className="bg-amber-400 h-full"
                  style={{ width: `${(ageingBuckets.watch / totalActive) * 100}%` }}
                  title={`31-45d Watch: ${ageingBuckets.watch}`}
                />
                <div
                  className="bg-orange-500 h-full"
                  style={{ width: `${(ageingBuckets.aged / totalActive) * 100}%` }}
                  title={`46-60d Aged: ${ageingBuckets.aged}`}
                />
                <div
                  className="bg-rose-600 h-full"
                  style={{ width: `${(ageingBuckets.critical / totalActive) * 100}%` }}
                  title={`61+d Critical: ${ageingBuckets.critical}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold">
                  <span>0–30d Fresh</span>
                  <span className="font-black">{ageingBuckets.fresh}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 font-semibold">
                  <span>31–45d Watch</span>
                  <span className="font-black">{ageingBuckets.watch}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 font-semibold">
                  <span>46–60d Aged</span>
                  <span className="font-black">{ageingBuckets.aged}</span>
                </div>
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-semibold">
                  <span>61+d Critical</span>
                  <span className="font-black">{ageingBuckets.critical}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold">Stock by Body Type</div>
              {bodyBreakdown.length === 0 ? (
                <div className="text-xs text-slate-400">No active vehicles in yard.</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {bodyBreakdown.map((item) => (
                    <Link
                      key={item.bodyType}
                      href="/admin/inventory"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-xs font-bold capitalize transition"
                    >
                      <span>{item.bodyType}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 text-[10px] font-black text-blue-600 dark:text-blue-400">
                        {item.count}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 2 cols: Vehicles on the Yard (sorted by oldest days in yard) */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold">Vehicles in Yard (Longest Standing First)</div>
              <Link href="/admin/inventory" className="text-xs font-bold text-blue-600 hover:underline">
                Manage All →
              </Link>
            </div>

            {yardPreview.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500">
                No active vehicles yet. Add your first vehicle in Inventory.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {yardPreview.map((v) => (
                  <Link
                    key={v.id}
                    href="/admin/inventory"
                    className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-blue-500/40 transition flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {v.title}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          #{v.stockNumber} • {v.bodyType.toUpperCase()}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0 ${
                          v.condition === "new"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {v.condition}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Gauge className="w-3.5 h-3.5" />
                        <span>{formatKm(v.odometerKm)}</span>
                      </span>
                      <span className="font-black text-sm text-blue-600 dark:text-blue-400">
                        {formatAud(v.totalPriceCents)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-[10px] font-bold">
                      <span
                        className={
                          v.daysInYard >= 60
                            ? "text-rose-600"
                            : v.daysInYard >= 31
                              ? "text-amber-600"
                              : "text-emerald-600"
                        }
                      >
                        {v.daysInYard}d in yard
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <ShieldCheck className="w-3 h-3 text-emerald-500" />
                        <span>PPSR: {v.ppsrStatus.replace("_", " ")}</span>
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Actionable Work Queue */}
      <section aria-label="Daily Work Queue" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
            Today&apos;s Priority Tasks
          </h2>
          <span className="text-[11px] text-slate-400">
            Click any card to jump straight in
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

      {/* 3. Leads Pipeline + Branches/Website/Plan */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* CRM Leads Funnel */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-black">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>Leads &amp; CRM Pipeline ({leadsFunnel.total} total)</span>
            </div>
            <Link href="/admin/leads" className="text-xs font-bold text-blue-600 hover:underline">
              Open Board →
            </Link>
          </div>

          <div className="space-y-3 text-xs">
            {[
              { label: "New Enquiries", count: leadsFunnel.newCount, color: "bg-indigo-600" },
              { label: "Contacted", count: leadsFunnel.contactedCount, color: "bg-blue-500" },
              { label: "Test Drive / Negotiating", count: leadsFunnel.negotiationCount, color: "bg-amber-500" },
              { label: "Won / Settled", count: leadsFunnel.wonCount, color: "bg-emerald-600" },
            ].map((stage) => {
              const pct = leadsFunnel.total > 0 ? Math.round((stage.count / leadsFunnel.total) * 100) : 0;
              return (
                <div key={stage.label} className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-slate-600 dark:text-slate-300">{stage.label}</span>
                    <span>{stage.count}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${stage.color}`} style={{ width: `${Math.max(4, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Platform, Branches & Marketing Readiness */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-black">
              <Globe className="w-4 h-4 text-cyan-500" />
              <span>Branches, Website &amp; Plan</span>
            </div>
            <Link href="/admin/billing" className="text-xs font-bold text-blue-600 hover:underline">
              Manage Plan →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <Link
              href="/admin/billing"
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <span className="flex items-center gap-2 font-semibold">
                <CreditCard className="w-4 h-4 text-amber-500" />
                <span>{platformStatus.planName}</span>
              </span>
              <span className="font-mono font-bold">
                {kpis.activeInventoryCount}/{platformStatus.maxVehicles}
              </span>
            </Link>

            <Link
              href="/admin/branches"
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <span className="flex items-center gap-2 font-semibold">
                <Building2 className="w-4 h-4 text-cyan-500" />
                <span>Yards &amp; Staff</span>
              </span>
              <span className="font-bold">
                {platformStatus.activeBranchesCount} • {platformStatus.staffCount}
              </span>
            </Link>

            <Link
              href="/admin/domains"
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <span className="flex items-center gap-2 font-semibold">
                <Globe className="w-4 h-4 text-blue-500" />
                <span>Domain</span>
              </span>
              <span className="font-mono text-[11px] truncate max-w-[130px]">
                {platformStatus.primaryDomain || "Subdomain"}
              </span>
            </Link>

            <Link
              href="/admin/settings"
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <span className="flex items-center gap-2 font-semibold">
                <Megaphone className="w-4 h-4 text-pink-500" />
                <span>Ad Pixels</span>
              </span>
              <span className="font-bold">
                {platformStatus.hasMetaPixel ? "FB ✓" : "FB —"} •{" "}
                {platformStatus.hasGoogleTag ? "GA4 ✓" : "GA4 —"}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Actionable Work Queue */}
      <section aria-label="Daily Work Queue" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
            Today&apos;s Priority Tasks
          </h2>
          <span className="text-[11px] text-slate-400">
            Click any card to jump straight in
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

      {/* 4. Financial KPI Cards (Mask-Protected in Privacy Mode) */}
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

      {/* 2. Actionable Work Queue */}
      <section aria-label="Daily Work Queue" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
            Today&apos;s Priority Tasks
          </h2>
          <span className="text-[11px] text-slate-400">
            Click any card to jump straight in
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

      {/* 5. Revenue / Profit Graph + Recent Leads + Recent Settled Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span>Profit &amp; Cost Breakdown</span>
            </div>
            <Link
              href="/admin/accounting"
              className="text-xs font-bold text-blue-600 hover:underline"
            >
              Ledger →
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
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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

        {/* Recent Buyer Enquiries */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Latest Buyer Leads</h3>
            <Link href="/admin/leads" className="text-xs font-bold text-blue-600 hover:underline">
              All Leads →
            </Link>
          </div>

          <div className="space-y-3">
            {recentLeads.length === 0 ? (
              <div className="text-xs text-slate-500 py-4">No buyer leads yet.</div>
            ) : (
              recentLeads.map((lead) => (
                <Link
                  key={lead.id}
                  href="/admin/leads"
                  className="block p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 hover:border-blue-500/40 transition text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{lead.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                      {lead.stage.replace("_", " ")}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {lead.vehicleTitle} {lead.phone ? `• ${lead.phone}` : ""}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Recent Settled Sales */}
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
            {recentSales.length === 0 ? (
              <div className="text-xs text-slate-500 py-4">No settled sales recorded yet.</div>
            ) : (
              recentSales.slice(0, 4).map((sale) => (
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
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
