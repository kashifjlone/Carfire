"use client";

import React, { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { setActiveBranchCookieAction } from "@/lib/branches/actions";

export interface BranchOption {
  id: string;
  name: string;
  state: string;
}

export function BranchSwitcher({
  branches,
  activeBranchId,
  canViewAllBranches = true,
}: {
  branches: BranchOption[];
  activeBranchId: string;
  canViewAllBranches?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleChange = (nextVal: string) => {
    startTransition(async () => {
      await setActiveBranchCookieAction(nextVal);
      router.refresh();
    });
  };

  return (
    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
      <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
      <span className="hidden sm:inline text-slate-400">Active Yard:</span>
      <select
        aria-label="Active Dealership Branch"
        value={activeBranchId}
        disabled={isPending || (!canViewAllBranches && branches.length <= 1)}
        onChange={(e) => handleChange(e.target.value)}
        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
      >
        {canViewAllBranches && (
          <option value="all">All Branches ({branches.length})</option>
        )}
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name} ({b.state})
          </option>
        ))}
      </select>
    </div>
  );
}
