"use client";

import React, { useEffect, useMemo, useState } from "react";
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
  Lock,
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
  { href: "/admin", label: "Dashboard Home", icon: LayoutDashboard, iconColor: "text-cyan-600 dark:text-cyan-400" },
  { href: "/admin/inventory", label: "Inventory", icon: Car, iconColor: "text-blue-600 dark:text-blue-400" },
];

const MID_ITEMS: NavItem[] = [
  { href: "/admin/compliance", label: "Compliance & Register", icon: FileCheck, iconColor: "text-emerald-600 dark:text-emerald-400" },
  { href: "/admin/leads", label: "Leads & CRM", icon: Users, iconColor: "text-indigo-600 dark:text-indigo-400", badge: "leads" },
];

const FINANCE_SUB_ITEMS: NavItem[] = [
  { href: "/admin/discount-audit", label: "Discount Audit & Pay", icon: BadgePercent, iconColor: "text-amber-600 dark:text-amber-400" },
  { href: "/admin/cash-flow", label: "Cash Flow Ledger", icon: ArrowLeftRight, iconColor: "text-emerald-600 dark:text-emerald-400" },
  { href: "/admin/accounting", label: "Accounting & BAS", icon: Landmark, iconColor: "text-emerald-600 dark:text-emerald-400" },
];

const MARKETING_SUB_ITEMS: NavItem[] = [
  { href: "/admin/marketing/window-cards", label: "Print Windscreen Cards", icon: QrCode, iconColor: "text-cyan-600 dark:text-cyan-400" },
  { href: "/admin/marketing/email", label: "Email Marketing", icon: Mail, iconColor: "text-blue-600 dark:text-blue-400" },
  { href: "/admin/marketing/sms", label: "SMS", icon: MessageSquare, iconColor: "text-indigo-600 dark:text-indigo-400" },
  { href: "/admin/marketing/social", label: "Social Media", icon: Share2, iconColor: "text-pink-600 dark:text-pink-400" },
  { href: "/admin/marketing/google-ads", label: "Google Ads", icon: Megaphone, iconColor: "text-amber-600 dark:text-amber-400" },
  { href: "/admin/syndication", label: "Car Portals", icon: Share2, iconColor: "text-sky-600 dark:text-sky-400" },
];

const WEBSITE_SUB_ITEMS: NavItem[] = [
  { href: "/admin/pages", label: "Web Pages", icon: FileText, iconColor: "text-cyan-600 dark:text-cyan-400" },
  { href: "/admin/domains", label: "Domains & DNS", icon: Globe, iconColor: "text-blue-600 dark:text-blue-400" },
];

const ACCOUNT_MANAGEMENT_ITEMS: NavItem[] = [
  { href: "/admin/branches", label: "Branches & Yards", icon: Building2, iconColor: "text-sky-600 dark:text-cyan-400" },
  { href: "/admin/team", label: "Team & Staff", icon: UserCheck, iconColor: "text-purple-600 dark:text-purple-400" },
  { href: "/admin/settings", label: "Branding & Identity", icon: Palette, iconColor: "text-pink-600 dark:text-pink-400" },
  { href: "/admin/billing", label: "Billing & Subscriptions", icon: CreditCard, iconColor: "text-amber-600 dark:text-amber-400" },
  { href: "/admin/audit", label: "DMS Audit Logs", icon: Shield, iconColor: "text-slate-500 dark:text-slate-400" },
];

export function filterAdminNavItems<T extends { label: string }>(items: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => item.label.toLowerCase().includes(q));
}

export function AdminSidebarNav({
  newLeadsCount,
  collapsed = false,
  onExpandRequest,
  metaSocialEnabled = true,
}: {
  newLeadsCount: number;
  collapsed?: boolean;
  onExpandRequest?: () => void;
  metaSocialEnabled?: boolean;
}) {
  const pathname = usePathname();
  const [search, setSearch] = useState("");

  const isFinanceRouteActive = FINANCE_SUB_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );
  const isWebsiteRouteActive = WEBSITE_SUB_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );
  const isMarketingRouteActive = MARKETING_SUB_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );

  type SidebarSection = "finance" | "marketing" | "website";
  const activeRouteSection: SidebarSection | null = isFinanceRouteActive
    ? "finance"
    : isMarketingRouteActive
    ? "marketing"
    : isWebsiteRouteActive
    ? "website"
    : null;

  // Single-open accordion: opening one collapsible group automatically closes the others.
  const [openSection, setOpenSection] = useState<SidebarSection | null>(activeRouteSection);

  useEffect(() => {
    setOpenSection(activeRouteSection);
  }, [activeRouteSection]);

  const handleToggleSection = (section: SidebarSection) => {
    if (collapsed) {
      onExpandRequest?.();
      setOpenSection(section);
      return;
    }
    setOpenSection((prev) => (prev === section ? null : section));
  };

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

  const showFinanceExpanded = Boolean(search.trim()) || openSection === "finance";
  const showMarketingExpanded = Boolean(search.trim()) || openSection === "marketing";
  const showWebsiteExpanded = Boolean(search.trim()) || openSection === "website";
  const totalMatches =
    filteredTop.length +
    filteredFinance.length +
    filteredMid.length +
    filteredMarketing.length +
    filteredWebsite.length +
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
        title={collapsed ? item.label : undefined}
        className={`flex items-center gap-2.5 ${
          collapsed ? "md:justify-center md:px-2" : "px-2.5"
        } px-2.5 ${compact ? "py-1.5 text-[11px]" : "py-1.5 text-[12px]"} rounded-xl transition ${
          isActive
            ? "bg-blue-600/12 dark:bg-blue-500/20 text-blue-700 dark:text-white font-semibold border border-blue-500/25 shadow-xs backdrop-blur-md"
            : "hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white text-slate-700 dark:text-slate-300 border border-transparent"
        }`}
      >
        <Icon className={`${compact ? "w-3 h-3" : "w-3.5 h-3.5"} ${item.iconColor} shrink-0`} />
        <span className={`${collapsed ? "md:hidden" : ""} truncate`}>{item.label}</span>
        {item.badge === "leads" && (
          <span className={collapsed ? "md:hidden" : ""}>
            <NewLeadBadge initialCount={newLeadsCount} />
          </span>
        )}
        {item.href === "/admin/marketing/social" && !metaSocialEnabled && (
          <span
            className={`${collapsed ? "md:hidden" : ""} ml-auto inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-black uppercase tracking-wider shrink-0`}
          >
            <Lock className="w-2.5 h-2.5" />
            Pro
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Instant Navigation Search */}
      <div className={`${collapsed ? "md:px-2.5" : "px-3"} px-3 pt-3 pb-1.5`}>
        {collapsed ? (
          <button
            type="button"
            onClick={() => onExpandRequest?.()}
            title="Expand & search menu"
            aria-label="Expand and search menu"
            className="hidden md:flex w-full items-center justify-center py-1.5 rounded-xl bg-white/60 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white backdrop-blur-md transition"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        ) : null}
        <div className={`relative flex items-center ${collapsed ? "md:hidden" : ""}`}>
          <Search className="w-3 h-3 text-slate-400 absolute left-2.5 pointer-events-none" />
          <input
            type="search"
            aria-label="Search admin navigation"
            placeholder="Search menu..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-7 pr-6 py-1.5 text-[11px] rounded-xl bg-white/65 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear menu search"
              className="absolute right-2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation Menu */}
      <nav className={`flex-1 ${collapsed ? "md:px-2.5" : "px-3"} px-3 py-1.5 space-y-0.5 text-[12px] font-medium overflow-y-auto`}>
        {filteredTop.map((item) => renderLink(item))}

        {/* Finance & Accounts Collapsible Section */}
        {filteredFinance.length > 0 && (
          <div className="space-y-0.5 pt-0.5">
            <button
              type="button"
              title={collapsed ? "Finance & Accounts" : undefined}
              onClick={() => handleToggleSection("finance")}
              aria-expanded={showFinanceExpanded}
              className={`w-full flex items-center ${
                collapsed ? "md:justify-center md:px-2" : "justify-between"
              } px-2.5 py-1.5 rounded-xl transition ${
                isFinanceRouteActive
                  ? "bg-white/75 dark:bg-white/10 text-slate-900 dark:text-white font-semibold border border-slate-200/80 dark:border-white/10"
                  : "hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white text-slate-700 dark:text-slate-300 border border-transparent"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className={`${collapsed ? "md:hidden" : ""} truncate`}>Finance &amp; Accounts</span>
              </span>
              <span className={collapsed ? "md:hidden" : ""}>
                {showFinanceExpanded ? (
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3 h-3 text-slate-400" />
                )}
              </span>
            </button>

            {showFinanceExpanded && (
              <div className={`ml-3 pl-2.5 border-l border-slate-300/60 dark:border-white/10 space-y-0.5 ${collapsed ? "md:hidden" : ""}`}>
                {filteredFinance.map((item) => renderLink(item, true))}
              </div>
            )}
          </div>
        )}

        {filteredMid.map((item) => renderLink(item))}

        {/* Marketing Collapsible Section */}
        {filteredMarketing.length > 0 && (
          <div className="space-y-0.5 pt-0.5">
            <button
              type="button"
              title={collapsed ? "Marketing" : undefined}
              onClick={() => handleToggleSection("marketing")}
              aria-expanded={showMarketingExpanded}
              className={`w-full flex items-center ${
                collapsed ? "md:justify-center md:px-2" : "justify-between"
              } px-2.5 py-1.5 rounded-xl transition ${
                isMarketingRouteActive
                  ? "bg-white/75 dark:bg-white/10 text-slate-900 dark:text-white font-semibold border border-slate-200/80 dark:border-white/10"
                  : "hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white text-slate-700 dark:text-slate-300 border border-transparent"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Megaphone className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0" />
                <span className={`${collapsed ? "md:hidden" : ""} truncate`}>Marketing</span>
              </span>
              <span className={collapsed ? "md:hidden" : ""}>
                {showMarketingExpanded ? (
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3 h-3 text-slate-400" />
                )}
              </span>
            </button>

            {showMarketingExpanded && (
              <div className={`ml-3 pl-2.5 border-l border-slate-300/60 dark:border-white/10 space-y-0.5 ${collapsed ? "md:hidden" : ""}`}>
                {filteredMarketing.map((item) => renderLink(item, true))}
              </div>
            )}
          </div>
        )}

        {(filteredWebsite.length > 0 || filteredAccountManagement.length > 0) && (
          <>
            <div className={`pt-3 pb-0.5 ${collapsed ? "md:hidden" : ""}`}>
              <div className="px-2.5 text-[9.5px] uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold">
                Management
              </div>
            </div>
            {collapsed && <div className="hidden md:block my-2 border-t border-slate-200/70 dark:border-white/10" />}

            {/* Manage Website Collapsible Section */}
            {filteredWebsite.length > 0 && (
              <div className="space-y-0.5 pt-0.5">
                <button
                  type="button"
                  title={collapsed ? "Manage Website" : undefined}
                  onClick={() => handleToggleSection("website")}
                  aria-expanded={showWebsiteExpanded}
                  className={`w-full flex items-center ${
                    collapsed ? "md:justify-center md:px-2" : "justify-between"
                  } px-2.5 py-1.5 rounded-xl transition ${
                    isWebsiteRouteActive
                      ? "bg-white/75 dark:bg-white/10 text-slate-900 dark:text-white font-semibold border border-slate-200/80 dark:border-white/10"
                      : "hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white text-slate-700 dark:text-slate-300 border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <AppWindow className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className={`${collapsed ? "md:hidden" : ""} truncate`}>Manage Website</span>
                  </span>
                  <span className={collapsed ? "md:hidden" : ""}>
                    {showWebsiteExpanded ? (
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-3 h-3 text-slate-400" />
                    )}
                  </span>
                </button>

                {showWebsiteExpanded && (
                  <div className={`ml-3 pl-2.5 border-l border-slate-300/60 dark:border-white/10 space-y-0.5 ${collapsed ? "md:hidden" : ""}`}>
                    {filteredWebsite.map((item) => renderLink(item, true))}
                  </div>
                )}
              </div>
            )}

            {filteredAccountManagement.map((item) => renderLink(item))}
          </>
        )}

        {totalMatches === 0 && (
          <div className="px-2.5 py-3 text-[11px] text-slate-400 text-center">
            No menu items match &ldquo;{search}&rdquo;.
          </div>
        )}

        <div className={`pt-3 pb-0.5 ${collapsed ? "md:hidden" : ""}`}>
          <div className="px-2.5 text-[9.5px] uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold">
            Storefront
          </div>
        </div>
        {collapsed && <div className="hidden md:block my-2 border-t border-slate-200/70 dark:border-white/10" />}

        <Link
          href="/storefront"
          target="_blank"
          title={collapsed ? "Live Website" : undefined}
          className={`flex items-center ${
            collapsed ? "md:justify-center md:px-2" : "justify-between"
          } px-2.5 py-1.5 rounded-xl hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition text-slate-700 dark:text-slate-300 group`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ExternalLink className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className={`${collapsed ? "md:hidden" : ""} truncate`}>Live Website</span>
          </div>
          <ChevronRight
            className={`w-3 h-3 text-slate-400 group-hover:translate-x-0.5 transition ${
              collapsed ? "md:hidden" : ""
            }`}
          />
        </Link>
      </nav>
    </div>
  );
}
