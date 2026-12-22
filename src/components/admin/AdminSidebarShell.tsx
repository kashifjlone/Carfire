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
        collapsedDesktop ? "md:p-3" : "p-4"
      } p-4 border-t border-slate-800 text-xs text-slate-400 space-y-2 shrink-0`}
    >
      {showSuperAdminLink && (
        <Link
          href="/super-admin"
          title="Super Admin Portal"
          className={`flex items-center ${
            collapsedDesktop ? "md:justify-center md:px-2" : "justify-between px-3"
          } justify-between px-3 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 font-bold transition`}
        >
          {collapsedDesktop ? (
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

      <div
        className={`flex items-center gap-2 ${collapsedDesktop ? "md:justify-center" : ""}`}
        title={`${userName || userEmail || "Signed In"} • ${roleLabel}`}
      >
        <Shield className="w-3.5 h-3.5 text-blue-400 shrink-0" />
        <div className={`min-w-0 ${collapsedDesktop ? "md:hidden" : ""}`}>
          <div className="text-[11px] font-bold text-slate-200 truncate">
            {userName || userEmail || "Signed In"}
          </div>
          <div className="text-[10px] text-blue-300 font-semibold truncate">
            {roleLabel}
          </div>
        </div>
      </div>

      <form action={signOutDealerAction}>
        <button
          type="submit"
          title="Sign Out"
          className={`w-full flex items-center ${
            collapsedDesktop ? "md:justify-center md:px-2" : "justify-center gap-2 px-3"
          } gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600/20 hover:text-rose-300 border border-slate-700/80 hover:border-rose-500/40 text-slate-300 font-bold text-[11px] transition`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className={collapsedDesktop ? "md:hidden" : ""}>Sign Out</span>
        </button>
      </form>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar with Burger Menu Trigger */}
      <div className="md:hidden sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 border border-slate-700/80 transition shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
              <Car className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight truncate">Carfire DMS</div>
              <div className="text-[10px] text-slate-400 truncate">{dealershipName}</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700/70 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-[10px] font-semibold text-slate-300">Live</span>
        </div>
      </div>

      {/* Mobile Slide-In Drawer Backdrop */}
      <div
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
        className={`md:hidden fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-300 ${
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Mobile Slide-In Drawer (Left to Right) */}
      <aside
        aria-label="Mobile navigation drawer"
        className={`md:hidden fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800 shadow-2xl transform transition-transform duration-300 ease-out ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 font-bold text-base text-white min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
                <Car className="w-5 h-5" />
              </div>
              <span className="truncate">Carfire DMS</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/70 transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 bg-slate-800/80 rounded-xl p-2.5 border border-slate-700/60 flex items-center justify-between">
            <div className="overflow-hidden">
              <div className="text-xs font-bold text-white truncate">{dealershipName}</div>
              <div className="text-[10px] text-slate-400">NSW MD #089123</div>
            </div>
            <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active Subscription" />
          </div>
        </div>

        <AdminSidebarNav newLeadsCount={newLeadsCount} />

        {renderFooter(false)}
      </aside>

      {/* Desktop Collapsible Sidebar (>= md) */}
      <aside
        className={`hidden md:flex ${
          isCollapsed ? "md:w-[74px]" : "md:w-64"
        } bg-slate-900 text-slate-300 flex-col border-r border-slate-800 shrink-0 transition-all duration-200`}
      >
        {/* Dealership Brand Banner + Collapse Button */}
        <div className={`${isCollapsed ? "p-3.5" : "p-5"} border-b border-slate-800`}>
          <div
            className={`flex items-center ${
              isCollapsed ? "flex-col gap-2.5" : "justify-between gap-2"
            }`}
          >
            <div className="flex items-center gap-2.5 font-bold text-lg text-white min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
                <Car className="w-5 h-5" />
              </div>
              <span className={`${isCollapsed ? "hidden" : ""} truncate`}>Carfire DMS</span>
            </div>

            <button
              type="button"
              onClick={toggleCollapsed}
              title={isCollapsed ? "Expand menu bar" : "Collapse menu bar"}
              aria-label={isCollapsed ? "Expand menu bar" : "Collapse menu bar"}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/70 transition shrink-0"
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
              isCollapsed ? "hidden" : ""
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

        {renderFooter(isCollapsed)}
      </aside>
    </>
  );
}
