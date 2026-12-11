import React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";
import { fetchSuperAdminDealerships } from "@/lib/super-admin/actions";
import { listPlatformAnnouncementsAction } from "@/lib/super-admin/announcements";
import { getMaintenanceState } from "@/lib/super-admin/maintenance";
import { listPlatformQuotesAction } from "@/lib/super-admin/quotes";
import { listSaasPaymentsAction } from "@/lib/super-admin/billing-actions";
import { SuperAdminDashboard } from "@/components/super-admin/SuperAdminDashboard";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-xl font-black">Platform Super-Admin Access Denied</h1>
          <p className="text-xs text-slate-400">{auth.error || "Unauthorized"}</p>
          <Link
            href="/login"
            className="inline-block px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  const [dealerships, announcements, maintenance, quotes, payments] = await Promise.all([
    fetchSuperAdminDealerships(),
    listPlatformAnnouncementsAction(),
    getMaintenanceState(),
    listPlatformQuotesAction(),
    listSaasPaymentsAction(),
  ]);

  return (
    <SuperAdminDashboard
      initialDealerships={dealerships}
      initialAnnouncements={announcements}
      initialMaintenance={maintenance}
      initialQuotes={quotes}
      initialPayments={payments}
      operatorEmail={auth.email}
    />
  );
}
