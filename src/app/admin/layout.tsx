import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { exitReadOnlySupportViewAction } from "@/lib/super-admin/actions";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { AdminSidebarShell } from "@/components/admin/AdminSidebarShell";
import { SubscriptionNoticeBanner } from "@/components/admin/SubscriptionNoticeBanner";
import { SubscriptionLockOverlay } from "@/components/admin/SubscriptionLockOverlay";
import { PlatformAnnouncementBanner } from "@/components/admin/PlatformAnnouncementBanner";
import { MaintenanceOverlay } from "@/components/admin/MaintenanceOverlay";
import { AppDownloadModal } from "@/components/pwa/AppDownloadModal";
import { AdminNotificationBell } from "@/components/admin/AdminNotificationBell";
import { AdminLiveVoiceDock } from "@/components/admin/AdminLiveVoiceDock";
import { BranchSwitcher } from "@/components/admin/BranchSwitcher";
import { getEffectiveBranchScope } from "@/lib/branches/scope";
import { buildSubscriptionNotice, type SubscriptionNotice } from "@/lib/billing/subscription-notice";
import { evaluateSubscriptionLock, type SubscriptionLockResult } from "@/lib/billing/subscription-lock";
import { resolveMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import { deriveDealerRealtimeTopic } from "@/lib/realtime/topics";
import { DealerRealtimeProvider } from "@/components/admin/DealerRealtimeProvider";
import { getActivePlatformAnnouncement } from "@/lib/super-admin/announcements";
import { getMaintenanceState } from "@/lib/super-admin/maintenance";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ctx, platformAuth] = await Promise.all([
    getAuthenticatedTenantContext(),
    requirePlatformAdmin(),
  ]);

  // Server-side defense-in-depth auth guard for /admin/*
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const isRealSupabase = Boolean(supabaseUrl && !supabaseUrl.includes("mock-project"));
  const enforceAuth =
    (isRealSupabase || process.env.ENFORCE_ADMIN_AUTH === "true") &&
    process.env.ALLOW_OPEN_DEMO_ADMIN !== "true";

  if (enforceAuth && !ctx.isAuthenticated) {
    const cookieStore = await cookies();
    const allowDemo = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true" || !isRealSupabase;
    const hasDemoCookie =
      allowDemo && cookieStore.get("carfire_demo_session")?.value === "1";

    if (!hasDemoCookie) {
      if (platformAuth.authorized) {
        redirect("/super-admin");
      }
      redirect("/login");
    }
  }

  let newLeadsCount = 0;
  let metaSocialEnabled = true;
  let subscriptionNotice: SubscriptionNotice | null = null;
  let subscriptionLock: SubscriptionLockResult = { locked: false };
  const admin = createServiceRoleClient();
  const shouldQueryDb = Boolean(admin && process.env.NODE_ENV !== "test");

  // Collapse all layout queries into ONE parallel batch instead of sequential waterfalls
  const [
    activeAnnouncement,
    maintenanceState,
    branchScope,
    leadsCountRes,
    dealerSubRes,
  ] = await Promise.all([
    getActivePlatformAnnouncement(),
    getMaintenanceState(),
    getEffectiveBranchScope({
      userId: ctx.userId,
      dealershipId: ctx.dealershipId,
      role: ctx.role,
    }),
    shouldQueryDb
      ? admin!
          .from("leads")
          .select("id", { count: "exact", head: true })
          .eq("dealership_id", ctx.dealershipId)
          .eq("stage", "new")
      : Promise.resolve({ count: null }),
    shouldQueryDb
      ? admin!
          .from("dealerships")
          .select("subscription_status, trial_ends_at, subscription_ends_at, plan_id, feature_flags")
          .eq("id", ctx.dealershipId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (typeof leadsCountRes.count === "number") {
    newLeadsCount = leadsCountRes.count;
  }

  const dealerSub = dealerSubRes.data;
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
    metaSocialEnabled = resolveMetaSocialSuiteAccess({
      planId: dealerSub.plan_id,
      featureFlags:
        dealerSub.feature_flags && typeof dealerSub.feature_flags === "object"
          ? (dealerSub.feature_flags as Record<string, unknown>)
          : null,
    }).enabled;
  }

  const dealerRealtimeTopic = ctx.dealershipId
    ? deriveDealerRealtimeTopic(ctx.dealershipId)
    : null;

  return (
    <DealerRealtimeProvider topic={dealerRealtimeTopic}>
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col md:flex-row text-slate-900 dark:text-slate-100">
      {/* Sidebar Navigation */}
      <AdminSidebarShell
        dealershipName={ctx.dealershipName}
        newLeadsCount={newLeadsCount}
        showSuperAdminLink={platformAuth.authorized}
        userName={ctx.userName}
        userEmail={ctx.userEmail}
        userRole={ctx.role}
        isSupportView={ctx.isSupportView}
        metaSocialEnabled={metaSocialEnabled}
      />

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
            branches={branchScope.visibleBranches.map((b) => ({
              id: b.id,
              name: b.name,
              state: b.state,
            }))}
            activeBranchId={branchScope.effectiveBranchId}
            canViewAllBranches={branchScope.canViewAllBranches}
          />
          <div className="flex items-center gap-3">
            <AdminNotificationBell initialUnreadCount={newLeadsCount} />
            <AppDownloadModal dealershipName={ctx.dealershipName} />
            <span className="hidden sm:inline-flex text-xs bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-900">
              ACL s 48 Compliant
            </span>
          </div>
        </header>

        <main className="p-6 md:p-8 flex-1">
          {children}
        </main>
        <AdminLiveVoiceDock isSupportView={ctx.isSupportView} />
      </div>
    </div>
    </DealerRealtimeProvider>
  );
}
