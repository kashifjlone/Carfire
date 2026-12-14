"use client";

import React, { useState } from "react";
import { Share2, Copy, Check, ExternalLink, ShieldCheck, CheckCircle2 } from "lucide-react";

interface FeedChannel {
  id: string;
  name: string;
  format: string;
  endpoint: string;
  description: string;
  badge: string;
}

const CHANNELS: FeedChannel[] = [
  {
    id: "google",
    name: "Google Vehicle Listings (Free Organic)",
    format: "XML (Google Merchant Center)",
    endpoint: "/api/feeds/google-vehicles.xml",
    description:
      "Free organic vehicle listings on Google Search & Google Business Profile via Merchant Center — zero ad spend required.",
    badge: "Free Organic",
  },
  {
    id: "facebook",
    name: "Facebook Automotive Inventory Ads (AIA)",
    format: "XML (Meta Catalog)",
    endpoint: "/api/feeds/facebook-aia.xml",
    description: "Automated dynamic retargeting across Facebook Marketplace & Instagram within 25km.",
    badge: "Zero Lead Fees",
  },
  {
    id: "carsales",
    name: "Carsales / Nexgate (TPLS)",
    format: "XML (TPLS Spec)",
    endpoint: "/api/feeds/portals?portal=carsales",
    description: "Bilateral TPLS feed with VIN, stock number, PPSR status, and ACL Drive-Away pricing.",
    badge: "TPLS Ready",
  },
  {
    id: "autotrader",
    name: "Gumtree / Autotrader Dealer Central",
    format: "CSV Feed",
    endpoint: "/api/feeds/portals?portal=autotrader",
    description: "Standardised CSV export synced for Dealer Central bulk ingestion and price updates.",
    badge: "Dealer Central",
  },
  {
    id: "drive",
    name: "Drive.com.au",
    format: "JSON Feed",
    endpoint: "/api/feeds/portals?portal=drive",
    description: "Real-time JSON listing syndication with statutory dealer licence metadata.",
    badge: "JSON API",
  },
];

export function PortalSyndicationHub({ publishedCount }: { publishedCount: number }) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://carfire-australia.vercel.app";

  const handleCopy = async (id: string, endpoint: string) => {
    const fullUrl = `${origin}${endpoint}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>
            All syndication feeds strictly broadcast <strong>published</strong> stock only with{" "}
            <strong>ACL s 48 Drive-Away pricing</strong> and zero private cost/margin exposure.
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{publishedCount} Active Vehicles Syncing</span>
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {CHANNELS.map((ch) => (
          <div
            key={ch.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-bold text-sm text-slate-900 dark:text-slate-100">{ch.name}</h2>
                    <div className="text-[11px] font-mono text-slate-500">{ch.format}</div>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 uppercase">
                  {ch.badge}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
                {ch.description}
              </p>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">
                {ch.endpoint}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleCopy(ch.id, ch.endpoint)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                >
                  {copiedId === ch.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-600">Copied URL</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Feed URL</span>
                    </>
                  )}
                </button>

                <a
                  href={ch.endpoint}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <span>Preview</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
