"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Car,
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
  ChevronDown,
  Search,
  X,
  ArrowLeftRight,
  Building2,
  Wallet,
  FileText,
  AppWindow,
  Megaphone,
  QrCode,
  Mail,
  MessageSquare,
} from "lucide-react";
import { NewLeadBadge } from "@/components/admin/NewLeadBadge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  badge?: "leads";
}

const TOP_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard Home", icon: LayoutDashboard, iconColor: "text-cyan-400" },
  { href: "/admin/inventory", label: "Inventory", icon: Car, iconColor: "text-blue-400" },
  { href: "/admin/branches", label: "Branches & Yards", icon: Building2, iconColor: "text-cyan-400" },
];

const MID_ITEMS: NavItem[] = [
  { href: "/admin/compliance", label: "Compliance & Register", icon: FileCheck, iconColor: "text-emerald-400" },
  { href: "/admin/leads", label: "Leads & CRM", icon: Users, iconColor: "text-indigo-400", badge: "leads" },
  { href: "/admin/team", label: "Team & Staff", icon: UserCheck, iconColor: "text-purple-400" },
];

const FINANCE_SUB_ITEMS: NavItem[] = [
  { href: "/admin/discount-audit", label: "Discount Audit & Pay", icon: BadgePercent, iconColor: "text-amber-400" },
  { href: "/admin/cash-flow", label: "Cash Flow Ledger", icon: ArrowLeftRight, iconColor: "text-emerald-400" },
  { href: "/admin/accounting", label: "Accounting & BAS", icon: Landmark, iconColor: "text-emerald-400" },
];

const MARKETING_SUB_ITEMS: NavItem[] = [
  { href: "/admin/marketing/window-cards", label: "Print Windscreen Cards", icon: QrCode, iconColor: "text-cyan-400" },
  { href: "/admin/marketing/email", label: "Email Marketing", icon: Mail, iconColor: "text-blue-400" },
  { href: "/admin/marketing/sms", label: "SMS", icon: MessageSquare, iconColor: "text-indigo-400" },
  { href: "/admin/marketing/social", label: "Social Media", icon: Share2, iconColor: "text-pink-400" },
  { href: "/admin/marketing/google-ads", label: "Google Ads", icon: Megaphone, iconColor: "text-amber-400" },
];

const WEBSITE_SUB_ITEMS: NavItem[] = [
  { href: "/admin/pages", label: "Web Pages", icon: FileText, iconColor: "text-cyan-400" },
  { href: "/admin/domains", label: "Domains & DNS", icon: Globe, iconColor: "text-blue-400" },
];

const BOTTOM_ITEMS: NavItem[] = [
  { href: "/admin/syndication", label: "Portal Feeds", icon: Share2, iconColor: "text-sky-400" },
];

const ACCOUNT_MANAGEMENT_ITEMS: NavItem[] = [
  { href: "/admin/settings", label: "Branding & Identity", icon: Palette, iconColor: "text-pink-400" },
  { href: "/admin/billing", label: "Billing & Subscriptions", icon: CreditCard, iconColor: "text-amber-400" },
  { href: "/admin/audit", label: "DMS Audit Logs", icon: Shield, iconColor: "text-slate-400" },
];

export function filterAdminNavItems<T extends { label: string }>(items: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => item.label.toLowerCase().includes(q));
}

export function AdminSidebarNav({ newLeadsCount }: { newLeadsCount: number }) {
  const pathname = usePathname();
  const [search, setSearch] = useState("");

  const isFinanceRouteActive = FINANCE_SUB_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );
  const [financeOpen, setFinanceOpen] = useState(isFinanceRouteActive);

  const isWebsiteRouteActive = WEBSITE_SUB_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );
  const [websiteOpen, setWebsiteOpen] = useState(isWebsiteRouteActive);

  const isMarketingRouteActive = MARKETING_SUB_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );
  const [marketingOpen, setMarketingOpen] = useState(isMarketingRouteActive);

  const filteredTop = useMemo(() => filterAdminNavItems(TOP_ITEMS, search), [search]);
  const filteredMid = useMemo(() => filterAdminNavItems(MID_ITEMS, search), [search]);
  const filteredFinance = useMemo(
    () =>
      search.trim() && "finance & accounts".includes(search.trim().toLowerCase())
        ? FINANCE_SUB_ITEMS
        : filterAdminNavItems(FINANCE_SUB_ITEMS, search),
    [search]
  );
  const filteredMarketing = useMemo(
    () =>
      search.trim() && "marketing".includes(search.trim().toLowerCase())
        ? MARKETING_SUB_ITEMS
        : filterAdminNavItems(MARKETING_SUB_ITEMS, search),
    [search]
  );
  const filteredWebsite = useMemo(
    () =>
      search.trim() &&
      ("manage website".includes(search.trim().toLowerCase()) ||
        "management".includes(search.trim().toLowerCase()))
        ? WEBSITE_SUB_ITEMS
        : filterAdminNavItems(WEBSITE_SUB_ITEMS, search),
    [search]
  );
  const filteredBottom = useMemo(() => filterAdminNavItems(BOTTOM_ITEMS, search), [search]);
  const filteredAccountManagement = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ACCOUNT_MANAGEMENT_ITEMS;
    if (
      "management".includes(q) ||
      "manage branding".includes(q) ||
      "manage billing & subscriptions".includes(q)
    ) {
      return ACCOUNT_MANAGEMENT_ITEMS;
    }
    return filterAdminNavItems(ACCOUNT_MANAGEMENT_ITEMS, search);
  }, [search]);

  const showFinanceExpanded = Boolean(search.trim()) || financeOpen || isFinanceRouteActive;
  const showMarketingExpanded = Boolean(search.trim()) || marketingOpen || isMarketingRouteActive;
  const showWebsiteExpanded = Boolean(search.trim()) || websiteOpen || isWebsiteRouteActive;
  const totalMatches =
    filteredTop.length +
    filteredFinance.length +
    filteredMid.length +
    filteredMarketing.length +
    filteredWebsite.length +
    filteredBottom.length +
    filteredAccountManagement.length;

  const renderLink = (item: NavItem, compact = false) => {
    const Icon = item.icon;
    const isActive =
      item.href === "/admin"
        ? pathname === "/admin"
        : pathname.startsWith(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        className={`flex items-center gap-3 px-3 ${compact ? "py-2 text-xs" : "py-2.5"} rounded-xl transition ${
          isActive
            ? "bg-blue-600/20 text-white border border-blue-500/30"
            : "hover:bg-slate-800 hover:text-white text-slate-300"
        }`}
      >
        <Icon className={`${compact ? "w-3.5 h-3.5" : "w-4 h-4"} ${item.iconColor} shrink-0`} />
        <span>{item.label}</span>
        {item.badge === "leads" && <NewLeadBadge initialCount={newLeadsCount} />}
      </Link>
    );
  };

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
        {filteredTop.map((item) => renderLink(item))}

        {/* Finance & Accounts Collapsible Section */}
        {filteredFinance.length > 0 && (
          <div className="space-y-1 pt-0.5">
            <button
              type="button"
              onClick={() => setFinanceOpen((prev) => !prev)}
              aria-expanded={showFinanceExpanded}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition ${
                isFinanceRouteActive
                  ? "bg-slate-800 text-white"
                  : "hover:bg-slate-800 hover:text-white text-slate-300"
              }`}
            >
              <span className="flex items-center gap-3">
                <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Finance &amp; Accounts</span>
              </span>
              {showFinanceExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {showFinanceExpanded && (
              <div className="ml-3 pl-3 border-l border-slate-800 space-y-1">
                {filteredFinance.map((item) => renderLink(item, true))}
              </div>
            )}
          </div>
        )}

        {filteredMid.map((item) => renderLink(item))}

        {/* Marketing Collapsible Section */}
        {filteredMarketing.length > 0 && (
          <div className="space-y-1 pt-0.5">
            <button
              type="button"
              onClick={() => setMarketingOpen((prev) => !prev)}
              aria-expanded={showMarketingExpanded}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition ${
                isMarketingRouteActive
                  ? "bg-slate-800 text-white"
                  : "hover:bg-slate-800 hover:text-white text-slate-300"
              }`}
            >
              <span className="flex items-center gap-3">
                <Megaphone className="w-4 h-4 text-pink-400 shrink-0" />
                <span>Marketing</span>
              </span>
              {showMarketingExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {showMarketingExpanded && (
              <div className="ml-3 pl-3 border-l border-slate-800 space-y-1">
                {filteredMarketing.map((item) => renderLink(item, true))}
              </div>
            )}
          </div>
        )}

        {filteredBottom.map((item) => renderLink(item))}

        {(filteredWebsite.length > 0 || filteredAccountManagement.length > 0) && (
          <>
            <div className="pt-4 pb-1">
              <div className="px-3 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                Management
              </div>
            </div>

            {/* Manage Website Collapsible Section */}
            {filteredWebsite.length > 0 && (
              <div className="space-y-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => setWebsiteOpen((prev) => !prev)}
                  aria-expanded={showWebsiteExpanded}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition ${
                    isWebsiteRouteActive
                      ? "bg-slate-800 text-white"
                      : "hover:bg-slate-800 hover:text-white text-slate-300"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <AppWindow className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Manage Website</span>
                  </span>
                  {showWebsiteExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>

                {showWebsiteExpanded && (
                  <div className="ml-3 pl-3 border-l border-slate-800 space-y-1">
                    {filteredWebsite.map((item) => renderLink(item, true))}
                  </div>
                )}
              </div>
            )}

            {filteredAccountManagement.map((item) => renderLink(item))}
          </>
        )}

        {totalMatches === 0 && (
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
