"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Globe,
  FileText,
  Car,
  QrCode,
  Tag,
  ShieldCheck,
  Smartphone,
  ExternalLink,
  Copy,
  Check,
  Palette,
  Search,
  Compass,
  ArrowUpRight,
} from "lucide-react";

export interface PublishedVehiclePageItem {
  id: string;
  slug: string;
  stockNumber: string;
  title: string;
  make: string;
  totalPriceCents: number;
}

interface WebPagesClientProps {
  dealershipName: string;
  primaryHost: string | null;
  domainCount: number;
  heroTitle: string;
  publishedVehicles: PublishedVehiclePageItem[];
  makes: string[];
}

type PageCategory = "all" | "core" | "dynamic" | "compliance";

interface WebsitePageEntry {
  id: string;
  name: string;
  badge: string;
  badgeClass: string;
  category: Exclude<PageCategory, "all">;
  path: string;
  previewPath: string | null;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  editHref?: string;
  editLabel?: string;
}

function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(Math.round(cents / 100));
}

export function WebPagesClient({
  dealershipName,
  primaryHost,
  domainCount,
  heroTitle,
  publishedVehicles,
  makes,
}: WebPagesClientProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<PageCategory>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const firstVehicle = publishedVehicles[0] ?? null;
  const firstMake = makes[0] ?? null;

  const baseDisplayUrl = primaryHost ? `https://${primaryHost}` : "";

  const pages = useMemo<WebsitePageEntry[]>(
    () => [
      {
        id: "index",
        name: "Index (Storefront Home)",
        badge: "Index Page",
        badgeClass: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
        category: "core",
        path: "/storefront",
        previewPath: "/storefront",
        description: `Main dealership landing page for ${dealershipName} featuring hero banner (“${heroTitle}”), live stock grid, and body/transmission filters.`,
        icon: Globe,
        editHref: "/admin/settings",
        editLabel: "Edit Branding & Hero",
      },
      {
        id: "new-cars",
        name: "New Cars Showroom",
        badge: "New Stock",
        badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        category: "core",
        path: "/storefront?condition=new",
        previewPath: "/storefront?condition=new",
        description: "Filtered storefront view displaying brand-new vehicles only.",
        icon: Car,
      },
      {
        id: "used-cars",
        name: "Used Cars Showroom",
        badge: "Used Stock",
        badgeClass: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
        category: "core",
        path: "/storefront?condition=used",
        previewPath: "/storefront?condition=used",
        description: "Filtered storefront view displaying pre-owned / used vehicles.",
        icon: Car,
      },
      {
        id: "sell-your-car",
        name: "Sell Your Car (Seller Intake)",
        badge: "Lead Intake",
        badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
        category: "core",
        path: "/sell-your-car",
        previewPath: "/sell-your-car",
        description:
          "Public seller appraisal & cash-offer intake page with photo upload, Turnstile protection, and instant indicative estimate.",
        icon: Car,
        editHref: "/admin/leads",
        editLabel: "View Seller Leads",
      },
      {
        id: "locations",
        name: "Dealership Yards & Locations",
        badge: "Multi-Branch",
        badgeClass: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20",
        category: "core",
        path: "/locations",
        previewPath: "/locations",
        description:
          "Auto-activated when you have 2+ active branches. Shows each yard's address, phone, stock count, and View Yard Inventory button.",
        icon: Globe,
        editHref: "/admin/branches",
        editLabel: "Manage Branches",
      },
      {
        id: "about",
        name: "About Us",
        badge: "Core Page",
        badgeClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
        category: "core",
        path: "/about",
        previewPath: "/about",
        description:
          "Dealership story, ACL s 48 promise, opening hours, ABN, and motor dealer licence details synced from Branding & Identity.",
        icon: FileText,
        editHref: "/admin/settings",
        editLabel: "Edit About Text",
      },
      {
        id: "contact",
        name: "Contact Us",
        badge: "Core Page",
        badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        category: "core",
        path: "/contact",
        previewPath: "/contact",
        description:
          "Public enquiry form (Turnstile + rate-limited CRM ingestion), showroom hours, phone, and branch addresses.",
        icon: FileText,
        editHref: "/admin/leads",
        editLabel: "View Enquiries",
      },
      {
        id: "blog",
        name: "Blog & Buying Guides",
        badge: "Editorial",
        badgeClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
        category: "core",
        path: "/blog",
        previewPath: "/blog",
        description:
          "Dealership blog & Australian car-buying guides (/blog & /blog/[slug]) to drive organic search traffic.",
        icon: FileText,
      },
      {
        id: "vdp",
        name: "Vehicle Detail Page (VDP)",
        badge: "Dynamic Route",
        badgeClass: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20",
        category: "dynamic",
        path: "/vehicles/[slug]",
        previewPath: firstVehicle ? `/vehicles/${firstVehicle.slug}` : null,
        description:
          "Individual car listing page with gallery, drive-away ACL pricing, PPSR & warranty trust badges, WhatsApp CTA, Trade-In widget, and enquiry form.",
        icon: Car,
        editHref: "/admin/inventory",
        editLabel: "Manage Stock",
      },
      {
        id: "passport",
        name: "Digital Vehicle Passport",
        badge: "QR Window Card",
        badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        category: "dynamic",
        path: "/passport/[slug]",
        previewPath: firstVehicle ? `/passport/${firstVehicle.slug}` : null,
        description:
          "QR-scannable digital window card & compliance passport showing VIN, odometer, statutory warranty class, and dealer licence details.",
        icon: QrCode,
        editHref: "/admin/inventory",
        editLabel: "View Inventory",
      },
      {
        id: "used-make",
        name: "Used Make SEO Landing Pages",
        badge: "SEO Pages",
        badgeClass: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
        category: "dynamic",
        path: "/used/[make]",
        previewPath: firstMake ? `/used/${encodeURIComponent(firstMake.toLowerCase())}` : null,
        description:
          "Auto-generated brand landing pages (e.g. /used/toyota, /used/mazda) built from your active published stock for local search indexing.",
        icon: Tag,
      },
      {
        id: "track",
        name: "Buyer Enquiry & Appraisal Tracker",
        badge: "Customer Portal",
        badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
        category: "core",
        path: "/track/[token]",
        previewPath: null,
        description:
          "Private token-secured status page shared with buyers after submitting an online enquiry or trade-in valuation.",
        icon: Compass,
        editHref: "/admin/leads",
        editLabel: "View Leads",
      },
      {
        id: "privacy",
        name: "Privacy Policy (APP Compliance)",
        badge: "Compliance",
        badgeClass: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
        category: "compliance",
        path: "/privacy",
        previewPath: "/privacy",
        description:
          "Australian Privacy Principles (Privacy Act 1988 Cth) disclosure page linked from all buyer enquiry and trade-in forms.",
        icon: ShieldCheck,
      },
      {
        id: "manifest",
        name: "Per-Tenant Mobile App Manifest",
        badge: "PWA",
        badgeClass: "bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20",
        category: "compliance",
        path: "/manifest.webmanifest",
        previewPath: "/manifest.webmanifest",
        description:
          "Dynamic Web App Manifest serving your dealership name, theme colour, and icon for iOS & Android Home Screen installation.",
        icon: Smartphone,
        editHref: "/admin/settings",
        editLabel: "Edit App Theme",
      },
    ],
    [dealershipName, heroTitle, firstVehicle, firstMake]
  );

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pages.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.badge.toLowerCase().includes(q)
      );
    });
  }, [pages, search, category]);

  async function handleCopy(id: string, path: string) {
    const fullUrl =
      baseDisplayUrl || (typeof window !== "undefined" ? window.location.origin : "")
        ? `${baseDisplayUrl || window.location.origin}${path}`
        : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Website Page Templates
          </div>
          <div className="text-2xl font-black mt-1">{pages.length}</div>
          <div className="text-xs text-slate-500 mt-1">Index, VDP, Passport, SEO &amp; PWA</div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Live Vehicle Pages
          </div>
          <div className="text-2xl font-black mt-1 text-blue-600 dark:text-blue-400">
            {publishedVehicles.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Each has a VDP + QR Digital Passport
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            SEO Make Pages
          </div>
          <div className="text-2xl font-black mt-1 text-purple-600 dark:text-purple-400">
            {makes.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Auto-generated /used/[make] routes</div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Primary Domain
            </div>
            <div className="text-sm font-bold mt-1 truncate">
              {primaryHost || "Default Tenant Subdomain"}
            </div>
          </div>
          <Link
            href="/admin/domains"
            className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-cyan-600 dark:text-cyan-400 hover:underline"
          >
            <span>Manage Domains &amp; DNS ({domainCount})</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: "All Pages" },
              { id: "core", label: "Core Pages" },
              { id: "dynamic", label: "Dynamic Stock & SEO" },
              { id: "compliance", label: "Compliance & App" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                category === tab.id
                  ? "bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter web pages or routes..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Website Pages Directory */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-cyan-500" />
            <h2 className="text-sm font-black tracking-tight">
              Dealer Website Pages ({filteredPages.length})
            </h2>
          </div>
          <Link
            href="/storefront"
            target="_blank"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
          >
            <span>Open Index Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {filteredPages.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No website pages match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            filteredPages.map((page) => {
              const Icon = page.icon;
              const isCopied = copiedId === page.id;

              return (
                <div
                  key={page.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {page.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${page.badgeClass}`}
                        >
                          {page.badge}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Live
                        </span>
                      </div>

                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        {baseDisplayUrl ? `${baseDisplayUrl}${page.path}` : page.path}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                        {page.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {page.editHref && page.editLabel && (
                      <Link
                        href={page.editHref}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition"
                      >
                        <Palette className="w-3.5 h-3.5 text-pink-500" />
                        <span>{page.editLabel}</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopy(page.id, page.previewPath || page.path)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                          <span>Copy URL</span>
                        </>
                      )}
                    </button>

                    {page.previewPath ? (
                      <Link
                        href={page.previewPath}
                        target="_blank"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm"
                      >
                        <span>Open Page</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-semibold">
                        Token / Stock Required
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Live Vehicle VDPs & SEO Make Pages */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black">Published Vehicle Pages (VDP &amp; Passport)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Direct links to your live car detail pages and QR showroom passports.
              </p>
            </div>
            <Link
              href="/admin/inventory"
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage Stock →
            </Link>
          </div>

          {publishedVehicles.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              No published vehicles yet. Publish a vehicle in Inventory to generate its live VDP and Passport pages.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {publishedVehicles.slice(0, 8).map((v) => (
                <div
                  key={v.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {v.title}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono truncate">
                      Stock #{v.stockNumber} • {formatPrice(v.totalPriceCents)} • /vehicles/{v.slug}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/vehicles/${v.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold transition"
                    >
                      <span>VDP</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                    <Link
                      href={`/passport/${v.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-[11px] font-bold transition"
                    >
                      <QrCode className="w-3 h-3" />
                      <span>Passport</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5 space-y-4">
          <div>
            <h3 className="text-sm font-black">SEO Make Landing Pages</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Auto-indexed brand pages generated from your published inventory.
            </p>
          </div>

          {makes.length === 0 ? (
            <p className="text-xs text-slate-500">
              Publish vehicles to activate `/used/[make]` SEO landing pages.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {makes.map((make) => (
                <Link
                  key={make}
                  href={`/used/${encodeURIComponent(make.toLowerCase())}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500/50 text-xs font-bold transition"
                >
                  <span>/used/{make.toLowerCase()}</span>
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
