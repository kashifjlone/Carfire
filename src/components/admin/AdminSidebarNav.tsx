"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Car,
  Clock,
  FileSpreadsheet,
  Users,
  UserCheck,
  CreditCard,
  Landmark,
  BadgePercent,
  Globe,
  Palette,
  Shield,
  FileCheck,
  Share2,
  ExternalLink,
  ChevronRight,
  Search,
  X,
  ArrowLeftRight,
  MessageSquare,
  Building2,
} from "lucide-react";
import { NewLeadBadge } from "@/components/admin/NewLeadBadge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  badge?: "leads";
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard Home", icon: LayoutDashboard, iconColor: "text-cyan-400" },
  { href: "/admin/inventory", label: "Inventory", icon: Car, iconColor: "text-blue-400" },
  { href: "/admin/ageing", label: "Stock Ageing", icon: Clock, iconColor: "text-rose-400" },
  { href: "/admin/import", label: "Import Stock (CSV)", icon: FileSpreadsheet, iconColor: "text-emerald-400" },
  { href: "/admin/leads", label: "Leads & CRM", icon: Users, iconColor: "text-indigo-400", badge: "leads" },
  { href: "/admin/messages", label: "Message History", icon: MessageSquare, iconColor: "text-sky-400" },
  { href: "/admin/team", label: "Team & Staff", icon: UserCheck, iconColor: "text-purple-400" },
  { href: "/admin/branches", label: "Branches & Yards", icon: Building2, iconColor: "text-cyan-400" },
  { href: "/admin/discount-audit", label: "Discount Audit & Pay", icon: BadgePercent, iconColor: "text-amber-400" },
  { href: "/admin/cash-flow", label: "Cash Flow Ledger", icon: ArrowLeftRight, iconColor: "text-emerald-400" },
  { href: "/admin/billing", label: "Billing & Tax Invoices", icon: CreditCard, iconColor: "text-amber-400" },
  { href: "/admin/accounting", label: "Accounting & BAS", icon: Landmark, iconColor: "text-emerald-400" },
  { href: "/admin/domains", label: "Domains & DNS", icon: Globe, iconColor: "text-cyan-400" },
  { href: "/admin/settings", label: "Storefront Branding", icon: Palette, iconColor: "text-pink-400" },
  { href: "/admin/audit", label: "Audit Logs", icon: Shield, iconColor: "text-slate-400" },
  { href: "/admin/compliance", label: "Compliance & Register", icon: FileCheck, iconColor: "text-emerald-400" },
  { href: "/admin/syndication", label: "Portal Feeds", icon: Share2, iconColor: "text-sky-400" },
];

export function filterAdminNavItems<T extends { label: string }>(items: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => item.label.toLowerCase().includes(q));
}

export function AdminSidebarNav({ newLeadsCount }: { newLeadsCount: number }) {
  const pathname = usePathname();
  const [search, setSearch] = useState("");

  const filteredItems = useMemo(() => filterAdminNavItems(NAV_ITEMS, search), [search]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Instant Navigation Search */}
      <div className="px-4 pt-4 pb-2">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 pointer-events-none" />
          <input
            type="search"
            aria-label="Search admin navigation"
            placeholder="Search menu..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-7 py-2 text-xs rounded-xl bg-slate-800/80 border border-slate-700/70 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear menu search"
              className="absolute right-2.5 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation Menu */}
      <nav className="flex-1 px-4 py-2 space-y-1 text-sm font-medium overflow-y-auto">
        {filteredItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition ${
                isActive
                  ? "bg-blue-600/20 text-white border border-blue-500/30"
                  : "hover:bg-slate-800 hover:text-white text-slate-300"
              }`}
            >
              <Icon className={`w-4 h-4 ${item.iconColor}`} />
              <span>{item.label}</span>
              {item.badge === "leads" && <NewLeadBadge initialCount={newLeadsCount} />}
            </Link>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="px-3 py-4 text-xs text-slate-500 text-center">
            No menu items match &ldquo;{search}&rdquo;.
          </div>
        )}

        <div className="pt-4 pb-1">
          <div className="px-3 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
            Storefront
          </div>
        </div>

        <Link
          href="/storefront"
          target="_blank"
          className="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-800 hover:text-white transition text-slate-300 group"
        >
          <div className="flex items-center gap-3">
            <ExternalLink className="w-4 h-4 text-cyan-400" />
            <span>Live Website</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:translate-x-0.5 transition" />
        </Link>
      </nav>
    </div>
  );
}
