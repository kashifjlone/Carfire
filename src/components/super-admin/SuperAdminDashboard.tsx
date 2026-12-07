"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  Car,
  Users,
  ShieldCheck,
  Search,
  Eye,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import type { FeatureKey, PlanId } from "@/lib/billing/entitlements";
import {
  startReadOnlySupportViewAction,
  toggleDealershipFeatureAction,
  updateDealershipSubscriptionAction,
  type SuperAdminDealershipRow,
} from "@/lib/super-admin/actions";

const FEATURE_LABELS: Array<{ key: FeatureKey; label: string }> = [
  { key: "facebook_aia", label: "FB AIA" },
  { key: "portal_syndication", label: "Portals" },
  { key: "two_way_sms", label: "SMS" },
  { key: "custom_branding", label: "Branding" },
  { key: "multi_branch", label: "Multi-Branch" },
];

export function SuperAdminDashboard({
  initialDealerships,
  operatorEmail,
}: {
  initialDealerships: SuperAdminDealershipRow[];
  operatorEmail: string;
}) {
  const router = useRouter();
  const [dealerships, setDealerships] = useState<SuperAdminDealershipRow[]>(initialDealerships);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const filtered = dealerships.filter((d) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      d.email.toLowerCase().includes(q) ||
      d.abn.includes(q) ||
      (d.primaryDomain || "").toLowerCase().includes(q)
    );
  });

  const activePaidCount = dealerships.filter((d) => d.subscriptionStatus === "active").length;
  const trialingCount = dealerships.filter((d) => d.subscriptionStatus === "trialing").length;
  const totalVehicles = dealerships.reduce((acc, d) => acc + d.vehicleCount, 0);

  const handlePlanOrStatusUpdate = async (
    dealerId: string,
    updates: {
      planId?: PlanId;
      subscriptionStatus?: "trialing" | "active" | "past_due" | "canceled";
      extendTrialDays?: number;
    }
  ) => {
    setNotice(null);
    setBusyId(dealerId);
    const res = await updateDealershipSubscriptionAction({ dealershipId: dealerId, ...updates });
    setBusyId(null);

    if (!res.success) {
      setNotice({ type: "err", text: res.error || "Failed to update dealership subscription." });
      return;
    }

    setDealerships((prev) =>
      prev.map((d) =>
        d.id === dealerId
          ? {
              ...d,
              planId: updates.planId ?? d.planId,
              subscriptionStatus: updates.subscriptionStatus ?? d.subscriptionStatus,
              trialEndsAt: updates.extendTrialDays
                ? new Date(Date.now() + updates.extendTrialDays * 86400_000).toISOString()
                : d.trialEndsAt,
            }
          : d
      )
    );
    setNotice({ type: "ok", text: "Dealership subscription updated & logged in audit trail." });
  };

  const handleFeatureToggle = async (dealerId: string, featureKey: FeatureKey, currentVal: boolean) => {
    setNotice(null);
    setBusyId(`${dealerId}-${featureKey}`);
    const nextVal = !currentVal;
    const res = await toggleDealershipFeatureAction({
      dealershipId: dealerId,
      featureKey,
      enabled: nextVal,
    });
    setBusyId(null);

    if (!res.success) {
      setNotice({ type: "err", text: res.error || "Failed to toggle feature." });
      return;
    }

    setDealerships((prev) =>
      prev.map((d) =>
        d.id === dealerId
          ? { ...d, features: { ...d.features, [featureKey]: nextVal } }
          : d
      )
    );
  };

  const handleViewAsDealer = async (dealer: SuperAdminDealershipRow) => {
    setNotice(null);
    setBusyId(`view-${dealer.id}`);
    const res = await startReadOnlySupportViewAction({
      dealershipId: dealer.id,
      dealershipName: dealer.name,
    });
    setBusyId(null);

    if (!res.success) {
      setNotice({ type: "err", text: res.error || "Failed to start support view." });
      return;
    }

    router.push(res.redirectTo || "/admin/inventory");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Carfire Platform Owner Console</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Super Admin Dashboard</h1>
            <p className="text-xs text-slate-400 mt-1">
              Signed in as <span className="text-slate-200 font-semibold">{operatorEmail}</span> • Audited multi-tenant controls
            </p>
          </div>

          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold transition self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dealer Admin</span>
          </Link>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>Total Dealerships</span>
              <Building2 className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-2xl font-black mt-1">{dealerships.length}</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>Active Paid Yards</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black mt-1 text-emerald-400">{activePaidCount}</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>14-Day Free Trials</span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-black mt-1 text-amber-400">{trialingCount}</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>Total Platform Vehicles</span>
              <Car className="w-4 h-4 text-purple-400" />
            </div>
            <div className="text-2xl font-black mt-1">{totalVehicles}</div>
          </div>
        </div>

        {notice && (
          <div
            className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2 ${
              notice.type === "err"
                ? "bg-rose-950/40 border-rose-800 text-rose-300"
                : "bg-emerald-950/40 border-emerald-800 text-emerald-300"
            }`}
          >
            {notice.type === "err" ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dealership, ABN, email, or domain..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Dealerships Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-3.5 px-4">Dealership</th>
                  <th className="py-3.5 px-4">Stock / Leads</th>
                  <th className="py-3.5 px-4">Plan &amp; Status</th>
                  <th className="py-3.5 px-4">Feature Overrides</th>
                  <th className="py-3.5 px-4 text-right">Support Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-800/30 transition">
                    <td className="py-4 px-4">
                      <div className="font-bold text-sm text-white">{d.name}</div>
                      <div className="text-slate-400">{d.email} • ABN {d.abn}</div>
                      {d.primaryDomain && (
                        <div className="text-[11px] text-blue-400 mt-0.5">{d.primaryDomain}</div>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-semibold text-slate-200">
                        {d.publishedCount} live / {d.vehicleCount} total cars
                      </div>
                      <div className="text-slate-400 inline-flex items-center gap-1 mt-0.5">
                        <Users className="w-3 h-3" />
                        <span>{d.leadCount} leads</span>
                      </div>
                    </td>

                    <td className="py-4 px-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={d.planId}
                          disabled={busyId === d.id}
                          onChange={(e) => handlePlanOrStatusUpdate(d.id, { planId: e.target.value as PlanId })}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold"
                        >
                          <option value="plan_starter">Starter ($199)</option>
                          <option value="plan_growth">Growth ($349)</option>
                          <option value="plan_scale">Scale ($549)</option>
                        </select>

                        <select
                          value={d.subscriptionStatus}
                          disabled={busyId === d.id}
                          onChange={(e) =>
                            handlePlanOrStatusUpdate(d.id, {
                              subscriptionStatus: e.target.value as "trialing" | "active" | "past_due" | "canceled",
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold"
                        >
                          <option value="trialing">Trialing</option>
                          <option value="active">Active (Paid)</option>
                          <option value="past_due">Past Due</option>
                          <option value="canceled">Canceled</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => handlePlanOrStatusUpdate(d.id, { extendTrialDays: 14 })}
                        className="text-[11px] font-semibold text-amber-400 hover:underline"
                      >
                        + Extend Trial 14 Days
                      </button>
                    </td>

                    <td className="py-4 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {FEATURE_LABELS.map((f) => {
                          const enabled = d.features[f.key];
                          const isBusy = busyId === `${d.id}-${f.key}`;
                          return (
                            <button
                              key={f.key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleFeatureToggle(d.id, f.key, enabled)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                                enabled
                                  ? "bg-emerald-950/60 border-emerald-700 text-emerald-300"
                                  : "bg-slate-800 border-slate-700 text-slate-400"
                              }`}
                            >
                              {f.label}: {enabled ? "ON" : "OFF"}
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    <td className="py-4 px-4 text-right">
                      <button
                        type="button"
                        disabled={busyId === `view-${d.id}`}
                        onClick={() => handleViewAsDealer(d)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition disabled:opacity-50"
                      >
                        {busyId === `view-${d.id}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        <span>View as Dealer (Read-Only)</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
