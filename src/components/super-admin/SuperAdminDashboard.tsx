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
  Megaphone,
  Activity,
  AlertTriangle,
  Wrench,
  Inbox,
} from "lucide-react";
import {
  setMaintenanceModeAction,
  type MaintenanceState,
} from "@/lib/super-admin/maintenance";
import {
  updatePlatformQuoteStatusAction,
  type PlatformQuoteLead,
  type QuoteLeadStatus,
} from "@/lib/super-admin/quotes";
import type { FeatureKey, PlanId } from "@/lib/billing/entitlements";
import {
  startReadOnlySupportViewAction,
  toggleDealershipFeatureAction,
  updateDealershipSubscriptionAction,
  type SuperAdminDealershipRow,
} from "@/lib/super-admin/actions";
import { computeTenantActivitySummary } from "@/lib/super-admin/activity";
import {
  createPlatformAnnouncementAction,
  togglePlatformAnnouncementAction,
  type PlatformAnnouncement,
} from "@/lib/super-admin/announcements";

const FEATURE_LABELS: Array<{ key: FeatureKey; label: string }> = [
  { key: "facebook_aia", label: "FB AIA" },
  { key: "portal_syndication", label: "Portals" },
  { key: "two_way_sms", label: "SMS" },
  { key: "custom_branding", label: "Branding" },
  { key: "multi_branch", label: "Multi-Branch" },
];

export function SuperAdminDashboard({
  initialDealerships,
  initialAnnouncements = [],
  initialMaintenance,
  initialQuotes = [],
  operatorEmail,
}: {
  initialDealerships: SuperAdminDealershipRow[];
  initialAnnouncements?: PlatformAnnouncement[];
  initialMaintenance?: MaintenanceState;
  initialQuotes?: PlatformQuoteLead[];
  operatorEmail: string;
}) {
  const router = useRouter();
  const [dealerships, setDealerships] = useState<SuperAdminDealershipRow[]>(initialDealerships);
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>(initialAnnouncements);
  const [maintenance, setMaintenance] = useState<MaintenanceState>(
    initialMaintenance || {
      enabled: false,
      message: "Carfire is undergoing scheduled platform maintenance.",
      updatedAt: null,
      updatedBy: null,
    }
  );
  const [quotes, setQuotes] = useState<PlatformQuoteLead[]>(initialQuotes);
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");
  const [annSeverity, setAnnSeverity] = useState<"info" | "warning">("info");
  const [healthFilter, setHealthFilter] = useState<"all" | "at_risk">("all");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const activity = computeTenantActivitySummary(dealerships);

  const filtered = dealerships.filter((d) => {
    if (healthFilter === "at_risk") {
      const h = activity.byDealershipId[d.id];
      if (h !== "churn_risk" && h !== "unused") return false;
    }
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

  const handleBroadcastAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusyId("broadcast");
    const res = await createPlatformAnnouncementAction({
      title: annTitle,
      message: annMessage,
      severity: annSeverity,
    });
    setBusyId(null);

    if (!res.success || !res.announcement) {
      setNotice({ type: "err", text: res.error || "Failed to publish announcement." });
      return;
    }

    setAnnouncements((prev) => [
      res.announcement!,
      ...prev.map((a) => ({ ...a, active: false })),
    ]);
    setAnnTitle("");
    setAnnMessage("");
    setNotice({ type: "ok", text: "Platform announcement broadcast to all dealer dashboards." });
  };

  const handleToggleAnnouncement = async (id: string, active: boolean) => {
    const res = await togglePlatformAnnouncementAction(id, active);
    if (!res.success) return;
    setAnnouncements((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, active } : active ? { ...a, active: false } : a
      )
    );
  };

  const handleToggleMaintenance = async () => {
    setBusyId("maintenance");
    const res = await setMaintenanceModeAction({
      enabled: !maintenance.enabled,
      message: maintenance.message,
    });
    setBusyId(null);
    if (res.success && res.state) {
      setMaintenance(res.state);
      setNotice({
        type: "ok",
        text: res.state.enabled
          ? "Global Maintenance Mode ENABLED for all dealer dashboards."
          : "Maintenance Mode disabled.",
      });
    }
  };

  const handleQuoteStatusChange = async (id: string, status: QuoteLeadStatus) => {
    const res = await updatePlatformQuoteStatusAction({ id, status });
    if (!res.success) return;
    setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, status } : q)));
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

        {/* Tenant Activity & Churn Risk Strip */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-200">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>Tenant Health &amp; Churn Risk:</span>
            </div>
            <span className="text-emerald-400 font-semibold">
              Active: <strong>{activity.activeOrRecentCount}</strong>
            </span>
            <span className="text-amber-400 font-semibold">
              Cooling (3–6d): <strong>{activity.coolingCount}</strong>
            </span>
            <span className="text-rose-400 font-semibold inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Churn Risk (7+d / Past Due): <strong>{activity.churnRiskCount}</strong>
            </span>
            <span className="text-slate-400 font-semibold">
              Never Used: <strong>{activity.neverUsedCount}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setHealthFilter("all")}
              className={`px-3 py-1.5 rounded-xl font-bold transition ${
                healthFilter === "all"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              All ({dealerships.length})
            </button>
            <button
              type="button"
              onClick={() => setHealthFilter("at_risk")}
              className={`px-3 py-1.5 rounded-xl font-bold transition ${
                healthFilter === "at_risk"
                  ? "bg-rose-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              At-Risk &amp; Unused ({activity.churnRiskCount + activity.neverUsedCount})
            </button>
          </div>
        </div>

        {/* Platform Broadcast Announcements */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Megaphone className="w-4 h-4 text-blue-400" />
            <span>Broadcast Announcement to All Dealer Dashboards</span>
          </div>

          <form onSubmit={handleBroadcastAnnouncement} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Title (e.g. Scheduled Maintenance)"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="text"
              required
              maxLength={260}
              placeholder="Message shown in every dealer's /admin header..."
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              className="md:col-span-2 px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <div className="flex items-center gap-2">
              <select
                value={annSeverity}
                onChange={(e) => setAnnSeverity(e.target.value as "info" | "warning")}
                className="px-2.5 py-2 text-xs rounded-xl bg-slate-950 border border-slate-700 text-white"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
              </select>
              <button
                type="submit"
                disabled={busyId === "broadcast"}
                className="flex-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
              >
                Broadcast
              </button>
            </div>
          </form>

          {announcements.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              {announcements.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 text-xs bg-slate-950/70 px-3 py-2 rounded-xl border border-slate-800"
                >
                  <div className="truncate">
                    <strong className="text-slate-100">{a.title}:</strong>{" "}
                    <span className="text-slate-400">{a.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAnnouncement(a.id, !a.active)}
                    className={`px-2.5 py-1 rounded-lg font-bold shrink-0 ${
                      a.active
                        ? "bg-emerald-600/20 text-emerald-400 border border-emerald-500/40"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {a.active ? "Live (Click to Hide)" : "Hidden"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Maintenance Mode & Inbound Quote CRM */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Wrench className="w-4 h-4 text-amber-400" />
                <span>Maintenance Mode</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  maintenance.enabled
                    ? "bg-rose-600/20 text-rose-400 border border-rose-500/40"
                    : "bg-emerald-600/20 text-emerald-400 border border-emerald-500/40"
                }`}
              >
                {maintenance.enabled ? "Active" : "Normal"}
              </span>
            </div>
            <input
              type="text"
              value={maintenance.message}
              onChange={(e) => setMaintenance((m) => ({ ...m, message: e.target.value }))}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <button
              type="button"
              disabled={busyId === "maintenance"}
              onClick={handleToggleMaintenance}
              className={`w-full py-2 rounded-xl text-xs font-bold transition ${
                maintenance.enabled
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-amber-600 hover:bg-amber-700 text-white"
              }`}
            >
              {maintenance.enabled ? "Disable Maintenance Overlay" : "Enable Maintenance Overlay"}
            </button>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Inbox className="w-4 h-4 text-indigo-400" />
                <span>Inbound Demo &amp; Quote Requests (/get-quote)</span>
              </div>
              <span className="text-xs text-slate-400">{quotes.length} requests</span>
            </div>

            <div className="space-y-2 max-h-44 overflow-y-auto">
              {quotes.map((q) => (
                <div
                  key={q.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-100">
                      {q.dealershipName} ({q.state} • {q.stockSize} cars)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {q.contactName} • {q.phone} • {q.email}
                    </div>
                  </div>
                  <select
                    value={q.status}
                    onChange={(e) =>
                      handleQuoteStatusChange(q.id, e.target.value as QuoteLeadStatus)
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-bold text-slate-200"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="converted">Converted</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              ))}
            </div>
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
