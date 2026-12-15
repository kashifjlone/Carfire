"use client";

import React, { useState } from "react";
import { Users, UserPlus, Shield, CheckCircle2, Clock } from "lucide-react";
import { TeamMembersTable } from "./TeamMembersTable";
import { InviteStaffModal } from "./InviteStaffModal";
import type { StaffMember } from "@/lib/types/team";
import type { DealershipBranch } from "@/lib/branches/branch-store";

interface TeamManagementViewProps {
  initialMembers: StaffMember[];
  dealershipId: string;
  branches: DealershipBranch[];
}

export function TeamManagementView({
  initialMembers,
  dealershipId,
  branches,
}: TeamManagementViewProps) {
  const [members] = useState<StaffMember[]>(initialMembers);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  // Derived KPIs
  const totalStaff = members.length;
  const activeStaff = members.filter((m) => m.status === "active").length;
  const pendingInvites = members.filter((m) => m.status === "invited").length;
  const salesConsultants = members.filter((m) => m.role === "sales" || m.role === "manager").length;

  const handleRefresh = () => {
    // Re-fetch or trigger router refresh
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Team & Staff Access</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage dealership staff roles, branch permissions, and access levels (RBAC).
          </p>
        </div>

        <button
          onClick={() => setIsInviteModalOpen(true)}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition shadow-sm flex items-center gap-2 shrink-0 self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Invite Team Member</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Total Staff</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-slate-900 dark:text-slate-100">{totalStaff}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Across all branches</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Active Members</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">{activeStaff}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Signed in & operational</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Pending Invitations</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-amber-600 dark:text-amber-400">{pendingInvites}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Awaiting staff signup</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold">Sales Representatives</span>
            <Shield className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black mt-1 text-indigo-600 dark:text-indigo-400">{salesConsultants}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Managing floor enquiries</div>
        </div>
      </div>

      {/* Staff Table */}
      <TeamMembersTable initialMembers={members} onRefresh={handleRefresh} />

      {/* Invite Modal */}
      <InviteStaffModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        onSuccess={handleRefresh}
        dealershipId={dealershipId}
        branches={branches}
      />
    </div>
  );
}
