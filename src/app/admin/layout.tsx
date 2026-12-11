import React from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { exitReadOnlySupportViewAction } from "@/lib/super-admin/actions";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { AdminSidebarNav } from "@/components/admin/AdminSidebarNav";
import { SubscriptionNoticeBanner } from "@/components/admin/SubscriptionNoticeBanner";
import { SubscriptionLockOverlay } from "@/components/admin/SubscriptionLockOverlay";
import { PlatformAnnouncementBanner } from "@/components/admin/PlatformAnnouncementBanner";
import { MaintenanceOverlay } from "@/components/admin/MaintenanceOverlay";
import { AppDownloadModal } from "@/components/pwa/AppDownloadModal";
import { BranchSwitcher } from "@/components/admin/BranchSwitcher";
import { ACTIVE_BRANCH_COOKIE } from "@/lib/branches/branch-store";
import { fetchDealershipBranchesAction } from "@/lib/branches/actions";
import { buildSubscriptionNotice, type SubscriptionNotice } from "@/lib/billing/subscription-notice";
import { evaluateSubscriptionLock, type SubscriptionLockResult } from "@/lib/billing/subscription-lock";
import { getActivePlatformAnnouncement } from "@/lib/super-admin/announcements";
import { getMaintenanceState } from "@/lib/super-admin/maintenance";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";
import { Car, Shield } from "lucide-react";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthenticatedTenantContext();
  let newLeadsCount = 0;
  let subscriptionNotice: SubscriptionNotice | null = null;
  let subscriptionLock: SubscriptionLockResult = { locked: false };
  const [activeAnnouncement, maintenanceState, branches, cookieStore, platformAuth] = await Promise.all([
    getActivePlatformAnnouncement(),
    getMaintenanceState(),
    fetchDealershipBranchesAction(ctx.dealershipId),
    cookies(),
    requirePlatformAdmin(),
  ]);
  const activeBranches = branches.filter((b) => b.isActive);
  const cookieBranch = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value || "all";
  const activeBranchId =
    cookieBranch !== "all" && activeBranches.some((b) => b.id === cookieBranch)
      ? cookieBranch
      : "all";

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const [{ count }, { data: dealerSub }] = await Promise.all([
      admin
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("dealership_id", ctx.dealershipId)
        .eq("stage", "new"),
      admin
        .from("dealerships")
        .select("subscription_status, trial_ends_at, subscription_ends_at, plan_id")
        .eq("id", ctx.dealershipId)
        .maybeSingle(),
    ]);

    if (typeof count === "number") {
      newLeadsCount = count;
    }

    if (dealerSub) {
      subscriptionNotice = buildSubscriptionNotice({
        subscriptionStatus: dealerSub.subscription_status as string | null,
        trialEndsAt: dealerSub.trial_ends_at as string | null,
        planTier: dealerSub.plan_id as string | null,
      });
      subscriptionLock = evaluateSubscriptionLock({
        subscriptionStatus: dealerSub.subscription_status as string | null,
        trialEndsAt: dealerSub.trial_ends_at as string | null,
        subscriptionEndsAt: dealerSub.subscription_ends_at as string | null,
        isSupportView: ctx.isSupportView,
      });
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col md:flex-row text-slate-900 dark:text-slate-100">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800 shrink-0">
        {/* Dealership Brand Banner */}
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center gap-2.5 font-bold text-lg text-white">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <Car className="w-5 h-5" />
            </div>
            <span>Carfire DMS</span>
          </div>
          <div className="mt-3 bg-slate-800/80 rounded-xl p-2.5 border border-slate-700/60 flex items-center justify-between">
            <div className="overflow-hidden">
              <div className="text-xs font-bold text-white truncate">{ctx.dealershipName}</div>
              <div className="text-[10px] text-slate-400">NSW MD #089123</div>
            </div>
            <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active Subscription" />
          </div>
        </div>

        {/* Navigation Menu with Instant Search */}
        <AdminSidebarNav newLeadsCount={newLeadsCount} />

        {/* Footer Account Status */}
        <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-2">
          {platformAuth.authorized && (
            <Link
              href="/super-admin"
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 font-bold transition"
            >
              <span>Super Admin Portal</span>
              <span>→</span>
            </Link>
          )}
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-blue-400" />
            <span>Role: Dealership Owner</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Australian B2B SaaS • v2.3</span>
            <Link href="/login" className="text-blue-400 hover:underline font-semibold">
              Account
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col overflow-y-auto relative">
        <MaintenanceOverlay state={maintenanceState} />
        <SubscriptionLockOverlay lock={subscriptionLock} />
        {ctx.isSupportView && (
          <div className="bg-amber-500 text-slate-950 px-6 py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>
              Read-Only Support View Active ({ctx.dealershipName}) — Changes are disabled (15-min audited session).
            </span>
            <form action={exitReadOnlySupportViewAction}>
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-slate-950 text-white hover:bg-slate-800 transition"
              >
                Exit Support View
              </button>
            </form>
          </div>
        )}
        <SubscriptionNoticeBanner notice={subscriptionNotice} />
        <PlatformAnnouncementBanner announcement={activeAnnouncement} />
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between shrink-0">
          <BranchSwitcher
            branches={activeBranches.map((b) => ({
              id: b.id,
              name: b.name,
              state: b.state,
            }))}
            activeBranchId={activeBranchId}
          />
          <div className="flex items-center gap-3">
            <AppDownloadModal dealershipName={ctx.dealershipName} />
            <span className="text-xs bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-900">
              ACL s 48 Compliant
            </span>
          </div>
        </header>

        <main className="p-6 md:p-8 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
