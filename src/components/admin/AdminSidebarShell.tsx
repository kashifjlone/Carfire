"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Car,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import { AdminSidebarNav } from "@/components/admin/AdminSidebarNav";
import { signOutDealerAction } from "@/lib/auth/actions";
import type { StaffRole } from "@/lib/types/team";

const STORAGE_KEY = "carfire_admin_sidebar_collapsed";

const ROLE_LABELS: Record<StaffRole, string> = {
  owner: "Dealership Owner",
  admin: "Admin / GM",
  manager: "Branch Manager",
  sales: "Sales Rep",
  viewer: "Auditor / Viewer",
};

interface AdminSidebarShellProps {
  dealershipName: string;
  newLeadsCount: number;
  showSuperAdminLink: boolean;
  userName?: string;
  userEmail?: string;
  userRole?: StaffRole;
  isSupportView?: boolean;
  metaSocialEnabled?: boolean;
}

/**
 * Responsive navigation shell for the dealership admin portal:
 * - Mobile (< md): compact top bar with a burger button that slides a drawer left-to-right.
 * - Desktop (>= md): collapsible sidebar with persisted width state.
 */
export function AdminSidebarShell({
  dealershipName,
  newLeadsCount,
  showSuperAdminLink,
  userName,
  userEmail,
  userRole = "owner",
  isSupportView = false,
  metaSocialEnabled = true,
}: AdminSidebarShellProps) {
  const roleLabel = isSupportView
    ? "Super Admin (Read-Only)"
    : ROLE_LABELS[userRole] || "Staff Member";
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "1") setIsCollapsed(true);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  // Auto-close mobile drawer whenever route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Lock body scroll while mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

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

  const renderFooter = (collapsedDesktop: boolean) => (
    <div
      className={`${
        collapsedDesktop ? "md:p-2.5" : "p-3"
      } p-3 border-t border-slate-200/70 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300 space-y-2 shrink-0 bg-white/35 dark:bg-white/[0.03] backdrop-blur-md`}
    >
      {showSuperAdminLink && (
        <Link
          href="/super-admin"
          title="Super Admin Portal"
          className={`flex items-center ${
            collapsedDesktop ? "md:justify-center md:px-2" : "justify-between px-2.5"
          } justify-between px-2.5 py-1.5 rounded-xl bg-blue-600/12 hover:bg-blue-600/20 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 border border-blue-500/25 text-blue-700 dark:text-blue-200 font-bold text-[11px] transition`}
        >
          {collapsedDesktop ? (
            <>
              <Sparkles className="hidden md:block w-3.5 h-3.5" />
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

      <div
        className={`flex items-center gap-2 ${collapsedDesktop ? "md:justify-center" : ""}`}
        title={`${userName || userEmail || "Signed In"} • ${roleLabel}`}
      >
        <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
        <div className={`min-w-0 ${collapsedDesktop ? "md:hidden" : ""}`}>
          <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
            {userName || userEmail || "Signed In"}
          </div>
          <div className="text-[10px] text-blue-600 dark:text-blue-300 font-semibold truncate">
            {roleLabel}
          </div>
        </div>
      </div>

      <form action={signOutDealerAction}>
        <button
          type="submit"
          title="Sign Out"
          className={`w-full flex items-center ${
            collapsedDesktop ? "md:justify-center md:px-2" : "justify-center gap-1.5 px-2.5"
          } gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/60 dark:bg-white/5 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 border border-slate-200/80 dark:border-white/10 hover:border-rose-400/40 text-slate-700 dark:text-slate-200 font-semibold text-[11px] backdrop-blur-md transition`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className={collapsedDesktop ? "md:hidden" : ""}>Sign Out</span>
        </button>
      </form>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar with Burger Menu Trigger (Frosted Glass) */}
      <div className="md:hidden sticky top-0 z-30 bg-gradient-to-r from-white/80 via-slate-50/75 to-sky-50/75 dark:from-slate-900/80 dark:via-slate-900/75 dark:to-slate-950/80 backdrop-blur-xl text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2.5 shrink-0 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 active:scale-95 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shrink-0 shadow-sm">
              <Car className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-tight truncate">Carfire DMS</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{dealershipName}</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/70 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">Live</span>
        </div>
      </div>

      {/* Mobile Slide-In Drawer Backdrop */}
      <div
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
        className={`md:hidden fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm transition-opacity duration-300 ${
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Mobile Slide-In Drawer (Left to Right — Frosted Glass) */}
      <aside
        aria-label="Mobile navigation drawer"
        className={`md:hidden fixed inset-y-0 left-0 z-50 w-64 max-w-[82vw] bg-gradient-to-b from-white/88 via-slate-50/82 to-sky-50/78 dark:from-slate-900/88 dark:via-slate-900/82 dark:to-slate-950/88 backdrop-blur-2xl text-slate-700 dark:text-slate-200 flex flex-col border-r border-white/60 dark:border-white/10 shadow-2xl transform transition-transform duration-300 ease-out ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-3.5 border-b border-slate-200/70 dark:border-white/10 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white min-w-0">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shrink-0 shadow-sm">
                <Car className="w-4 h-4" />
              </div>
              <span className="truncate">Carfire DMS</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 text-slate-600 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-2.5 bg-white/60 dark:bg-white/[0.06] backdrop-blur-md rounded-xl p-2 border border-slate-200/70 dark:border-white/10 flex items-center justify-between">
            <div className="overflow-hidden">
              <div className="text-[11px] font-bold text-slate-800 dark:text-white truncate">{dealershipName}</div>
              <div className="text-[9.5px] text-slate-500 dark:text-slate-400">NSW MD #089123</div>
            </div>
            <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active Subscription" />
          </div>
        </div>

        <AdminSidebarNav newLeadsCount={newLeadsCount} metaSocialEnabled={metaSocialEnabled} />

        {renderFooter(false)}
      </aside>

      {/* Desktop Collapsible Sidebar (>= md — Frosted Glass) */}
      <aside
        className={`hidden md:flex ${
          isCollapsed ? "md:w-[68px]" : "md:w-60"
        } bg-gradient-to-b from-white/80 via-slate-50/70 to-sky-50/65 dark:from-slate-900/80 dark:via-slate-900/72 dark:to-slate-950/82 backdrop-blur-2xl text-slate-700 dark:text-slate-200 flex-col border-r border-slate-200/80 dark:border-white/10 shadow-[4px_0_24px_-12px_rgba(15,23,42,0.12)] shrink-0 transition-all duration-200`}
      >
        {/* Dealership Brand Banner + Collapse Button */}
        <div className={`${isCollapsed ? "p-3" : "p-3.5"} border-b border-slate-200/70 dark:border-white/10`}>
          <div
            className={`flex items-center ${
              isCollapsed ? "flex-col gap-2" : "justify-between gap-2"
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white min-w-0">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shrink-0 shadow-sm">
                <Car className="w-4 h-4" />
              </div>
              <span className={`${isCollapsed ? "hidden" : ""} truncate tracking-tight`}>Carfire DMS</span>
            </div>

            <button
              type="button"
              onClick={toggleCollapsed}
              title={isCollapsed ? "Expand menu bar" : "Collapse menu bar"}
              aria-label={isCollapsed ? "Expand menu bar" : "Collapse menu bar"}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 text-slate-600 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 shadow-xs transition shrink-0"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div
            className={`mt-2.5 bg-white/60 dark:bg-white/[0.06] backdrop-blur-md rounded-xl p-2 border border-slate-200/70 dark:border-white/10 flex items-center justify-between ${
              isCollapsed ? "hidden" : ""
            }`}
          >
            <div className="overflow-hidden">
              <div className="text-[11px] font-bold text-slate-800 dark:text-white truncate">{dealershipName}</div>
              <div className="text-[9.5px] text-slate-500 dark:text-slate-400">NSW MD #089123</div>
            </div>
            <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active Subscription" />
          </div>
        </div>

        {/* Navigation Menu with Instant Search */}
        <AdminSidebarNav
          newLeadsCount={newLeadsCount}
          collapsed={isCollapsed}
          onExpandRequest={expandSidebar}
          metaSocialEnabled={metaSocialEnabled}
        />

        {renderFooter(isCollapsed)}
      </aside>
    </>
  );
}
