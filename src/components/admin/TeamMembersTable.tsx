"use client";

import React, { useState } from "react";
import {
  Users,
  Search,
  Shield,
  Building2,
  Mail,
  Phone,
  CheckCircle2,
  Clock,
  Ban,
  Trash2,
  MoreVertical,
  Loader2,
} from "lucide-react";
import {
  updateStaffRoleAction,
  toggleStaffStatusAction,
  removeStaffMemberAction,
} from "@/lib/team/actions";
import { ROLE_PERMISSIONS, type StaffMember, type StaffRole, type StaffStatus } from "@/lib/types/team";

interface TeamMembersTableProps {
  initialMembers: StaffMember[];
  onRefresh: () => void;
}

export function TeamMembersTable({ initialMembers, onRefresh }: TeamMembersTableProps) {
  const [members, setMembers] = useState<StaffMember[]>(initialMembers);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Sync state if parent refreshes
  React.useEffect(() => {
    setMembers(initialMembers);
  }, [initialMembers]);

  const filteredMembers = members.filter((m) => {
    const matchesSearch =
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.email.toLowerCase().includes(search.toLowerCase()) ||
      m.phone.includes(search);
    const matchesRole = roleFilter === "all" || m.role === roleFilter;
    const matchesStatus = statusFilter === "all" || m.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const handleRoleChange = async (memberId: string, newRole: StaffRole) => {
    setProcessingId(memberId);
    const res = await updateStaffRoleAction({ memberId, newRole });
    setProcessingId(null);

    if (!res.success) {
      alert(res.error || "Failed to update role");
      return;
    }

    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, role: newRole } : m))
    );
    onRefresh();
  };

  const handleStatusToggle = async (memberId: string, currentStatus: StaffStatus) => {
    const nextStatus: StaffStatus = currentStatus === "suspended" ? "active" : "suspended";
    setProcessingId(memberId);
    const res = await toggleStaffStatusAction({ memberId, status: nextStatus });
    setProcessingId(null);

    if (!res.success) {
      alert(res.error || "Failed to update status");
      return;
    }

    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, status: nextStatus } : m))
    );
    onRefresh();
  };

  const handleRemove = async (memberId: string, name: string) => {
    if (!confirm(`Are you sure you want to remove ${name} from the dealership?`)) {
      return;
    }

    setProcessingId(memberId);
    const res = await removeStaffMemberAction({ memberId });
    setProcessingId(null);

    if (!res.success) {
      alert(res.error || "Failed to remove staff member");
      return;
    }

    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    onRefresh();
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
      {/* Table Toolbar */}
      <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search staff by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Roles</option>
            <option value="owner">Owners</option>
            <option value="admin">Admins</option>
            <option value="manager">Managers</option>
            <option value="sales">Sales</option>
            <option value="viewer">Viewers</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="invited">Pending Invite</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      {/* Staff Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/75 dark:bg-slate-800/50 text-slate-500 border-b border-slate-100 dark:border-slate-800 font-bold uppercase tracking-wider">
            <tr>
              <th className="py-3 px-6">Staff Member</th>
              <th className="py-3 px-6">Role & Permissions</th>
              <th className="py-3 px-6">Branch Access</th>
              <th className="py-3 px-6">Status</th>
              <th className="py-3 px-6">Last Active</th>
              <th className="py-3 px-6 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
            {filteredMembers.map((member) => {
              const roleDef = ROLE_PERMISSIONS[member.role];
              const isProcessing = processingId === member.id;

              return (
                <tr key={member.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  {/* Name & Contact */}
                  <td className="py-4 px-6">
                    <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                      {member.name}
                    </div>
                    <div className="flex items-center gap-2 text-slate-400 mt-1">
                      <Mail className="w-3 h-3" />
                      <span>{member.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-400 mt-0.5">
                      <Phone className="w-3 h-3" />
                      <span>{member.phone}</span>
                    </div>
                  </td>

                  {/* Role Selector */}
                  <td className="py-4 px-6">
                    {member.role === "owner" ? (
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${roleDef.badgeColor}`}>
                        <Shield className="w-3 h-3" />
                        <span>{roleDef.title}</span>
                      </span>
                    ) : (
                      <select
                        disabled={isProcessing}
                        value={member.role}
                        onChange={(e) => handleRoleChange(member.id, e.target.value as StaffRole)}
                        className={`text-xs font-bold rounded-lg px-2.5 py-1 border bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 ${roleDef.badgeColor}`}
                      >
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        <option value="sales">Sales</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    )}
                  </td>

                  {/* Branch Access */}
                  <td className="py-4 px-6">
                    {member.allBranches ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                        <Building2 className="w-3 h-3" />
                        <span>All Branches</span>
                      </span>
                    ) : (
                      <div className="space-y-1">
                        {member.branches.map((b) => (
                          <div key={b.branchId} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px]">
                            <Building2 className="w-2.5 h-2.5 text-slate-400" />
                            <span>{b.branchName}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>

                  {/* Status Badge */}
                  <td className="py-4 px-6">
                    {member.status === "active" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>Active</span>
                      </span>
                    )}
                    {member.status === "invited" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                        <Clock className="w-2.5 h-2.5" />
                        <span>Invited</span>
                      </span>
                    )}
                    {member.status === "suspended" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 text-[10px] font-bold">
                        <Ban className="w-2.5 h-2.5" />
                        <span>Suspended</span>
                      </span>
                    )}
                  </td>

                  {/* Last Active */}
                  <td className="py-4 px-6 text-slate-500">
                    {member.lastActive}
                  </td>

                  {/* Actions */}
                  <td className="py-4 px-6 text-right">
                    {member.role !== "owner" && (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          disabled={isProcessing}
                          onClick={() => handleStatusToggle(member.id, member.status)}
                          title={member.status === "suspended" ? "Reactivate member" : "Suspend member"}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                        <button
                          disabled={isProcessing}
                          onClick={() => handleRemove(member.id, member.name)}
                          title="Remove member"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}

            {filteredMembers.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-xs">No staff members found matching your search.</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
