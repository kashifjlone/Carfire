"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Car, PanelLeftClose, PanelLeftOpen, Shield, Sparkles } from "lucide-react";
import { AdminSidebarNav } from "@/components/admin/AdminSidebarNav";

const STORAGE_KEY = "carfire_admin_sidebar_collapsed";

interface AdminSidebarShellProps {
  dealershipName: string;
  newLeadsCount: number;
  showSuperAdminLink: boolean;
}

/**
 * Collapsible left navigation shell for the dealership admin portal.
 */
export function AdminSidebarShell({
  dealershipName,
  newLeadsCount,
  showSuperAdminLink,
}: AdminSidebarShellProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "1") setIsCollapsed(true);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const expandSidebar = () => {
    setIsCollapsed(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "0");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <aside
      className={`w-full ${
        isCollapsed ? "md:w-[74px]" : "md:w-64"
      } bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800 shrink-0 transition-all duration-200`}
    >
      {/* Dealership Brand Banner + Collapse Button */}
      <div className={`${isCollapsed ? "p-3.5" : "p-5"} border-b border-slate-800`}>
        <div
          className={`flex items-center ${
            isCollapsed ? "md:flex-col md:gap-2.5 justify-between" : "justify-between gap-2"
          }`}
        >
          <div className="flex items-center gap-2.5 font-bold text-lg text-white min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <span className={`${isCollapsed ? "md:hidden" : ""} truncate`}>Carfire DMS</span>
          </div>

          <button
            type="button"
            onClick={toggleCollapsed}
            title={isCollapsed ? "Expand menu bar" : "Collapse menu bar"}
            aria-label={isCollapsed ? "Expand menu bar" : "Collapse menu bar"}
            className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/70 transition shrink-0"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <div
          className={`mt-3 bg-slate-800/80 rounded-xl p-2.5 border border-slate-700/60 flex items-center justify-between ${
            isCollapsed ? "md:hidden" : ""
          }`}
        >
          <div className="overflow-hidden">
            <div className="text-xs font-bold text-white truncate">{dealershipName}</div>
            <div className="text-[10px] text-slate-400">NSW MD #089123</div>
          </div>
          <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active Subscription" />
        </div>
      </div>

      {/* Navigation Menu with Instant Search */}
      <AdminSidebarNav
        newLeadsCount={newLeadsCount}
        collapsed={isCollapsed}
        onExpandRequest={expandSidebar}
      />

      {/* Footer Account Status */}
      <div className={`${isCollapsed ? "md:p-3" : "p-4"} border-t border-slate-800 text-xs text-slate-400 space-y-2`}>
        {showSuperAdminLink && (
          <Link
            href="/super-admin"
            title="Super Admin Portal"
            className={`flex items-center ${
              isCollapsed ? "md:justify-center md:px-2" : "justify-between px-3"
            } py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 font-bold transition`}
          >
            {isCollapsed ? (
              <>
                <Sparkles className="hidden md:block w-4 h-4" />
                <span className="md:hidden">Super Admin Portal</span>
                <span className="md:hidden">→</span>
              </>
            ) : (
              <>
                <span>Super Admin Portal</span>
                <span>→</span>
              </>
            )}
          </Link>
        )}

        <div className={`flex items-center gap-2 ${isCollapsed ? "md:justify-center" : ""}`} title="Role: Dealership Owner">
          <Shield className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span className={isCollapsed ? "md:hidden" : ""}>Role: Dealership Owner</span>
        </div>

        <div
          className={`flex items-center justify-between text-[11px] text-slate-500 ${
            isCollapsed ? "md:hidden" : ""
          }`}
        >
          <span>Australian B2B SaaS • v2.3</span>
          <Link href="/login" className="text-blue-400 hover:underline font-semibold">
            Account
          </Link>
        </div>
      </div>
    </aside>
  );
}
