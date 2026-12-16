import React from "react";
import Link from "next/link";
import { MessageSquare, Sparkles, Clock, CalendarCheck, Trophy, TrendingUp } from "lucide-react";
import { LeadsKanban } from "@/components/admin/LeadsKanban";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantLeads } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

export default async function AdminLeadsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const { leads: sampleLeads } = await fetchTenantLeads(ctx.dealershipId);
  const dealershipId = ctx.dealershipId;

  const newEnquiriesCount = sampleLeads.filter((l) => l.stage === "new").length;
  const inProgressCount = sampleLeads.filter(
    (l) => l.stage === "contacted" || l.stage === "negotiating"
  ).length;
  const testDrivesCount = sampleLeads.filter((l) => l.stage === "test_drive_booked").length;
  const wonCount = sampleLeads.filter((l) => l.stage === "won").length;
  const conversionPct =
    sampleLeads.length > 0 ? ((wonCount / sampleLeads.length) * 100).toFixed(1) : "0.0";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Leads &amp; CRM</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage buyer enquiries, test drives, WhatsApp &amp; two-way SMS in one workspace.
          </p>
        </div>

        <Link
          href="/admin/messages"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold transition shadow-sm self-start"
        >
          <MessageSquare className="w-4 h-4 text-sky-500" />
          <span>Message History</span>
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 font-medium">
            <span>New Enquiries</span>
            <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black mt-1 text-blue-600">{newEnquiriesCount}</div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-1">Awaiting first contact</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 font-medium">
            <span>In Progress</span>
            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black mt-1 text-amber-600">{inProgressCount}</div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-1">Contacted &amp; negotiating</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 font-medium">
            <span>Test Drives</span>
            <CalendarCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black mt-1 text-indigo-600">{testDrivesCount}</div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-1">Booked appointments</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 font-medium">
            <span>Won / Sold</span>
            <Trophy className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black mt-1 text-emerald-600">{wonCount}</div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-1">Of {sampleLeads.length} total leads</div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 rounded-2xl shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 font-medium">
            <span>Win Conversion</span>
            <TrendingUp className="w-3.5 h-3.5 text-purple-500 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black mt-1 text-purple-600">{conversionPct}%</div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-1">Close rate</div>
        </div>
      </div>

      {/* CRM Workspace (List + Pipeline Board) */}
      <LeadsKanban initialLeads={sampleLeads} dealershipId={dealershipId} />
    </div>
  );
}
