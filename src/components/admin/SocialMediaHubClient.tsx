"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Share2, Copy, Check, ExternalLink, Megaphone, CheckCircle2, Settings } from "lucide-react";
import type { Vehicle } from "@/lib/types/inventory";
import { formatAud } from "@/lib/utils";
import { FbMarketplaceModal } from "@/components/admin/FbMarketplaceModal";

export function SocialMediaHubClient({
  publishedVehicles,
  dealershipName,
  metaPixelId,
}: {
  publishedVehicles: Vehicle[];
  dealershipName: string;
  metaPixelId: string;
}) {
  const [copied, setCopied] = useState(false);
  const [fbVehicle, setFbVehicle] = useState<Vehicle | null>(null);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://carfire-australia.vercel.app";

  const feedUrl = `${origin}/api/feeds/facebook-aia.xml`;

  const handleCopyFeed = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Facebook AIA Catalog Feed */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-black">Facebook &amp; Instagram Dynamic Ads (AIA)</h2>
              <p className="text-xs text-slate-500 mt-1">
                Paste this XML feed into Meta Commerce Manager to automatically advertise all{" "}
                {publishedVehicles.length} published vehicles across Facebook Marketplace, Feed &amp; Instagram.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
              Auto-Sync XML
            </span>
          </div>

          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] truncate">
            /api/feeds/facebook-aia.xml
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyFeed}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied Feed URL" : "Copy Catalog Feed URL"}</span>
            </button>
            <a
              href="/api/feeds/facebook-aia.xml"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <span>Preview XML</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Meta Pixel Retargeting */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <Megaphone className="w-4 h-4 text-pink-500" />
                <span>Meta Pixel Retargeting</span>
              </div>
              {metaPixelId ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Active: {metaPixelId}</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  Not Configured
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Automatically tracks vehicle views and buyer leads on your public storefront so you can retarget interested shoppers on Facebook &amp; Instagram.
            </p>
          </div>

          <Link
            href="/admin/settings"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{metaPixelId ? "Update Meta Pixel ID" : "Connect Meta Pixel ID"}</span>
          </Link>
        </div>
      </div>

      {/* 1-Click Free Facebook Marketplace Posts */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-black">1-Click Free Facebook Marketplace Posts</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Copy formatted vehicle details, download the cover photo, and post to Facebook Marketplace in 20 seconds with zero ban risk.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {publishedVehicles.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Publish vehicles in Inventory to post them to Facebook Marketplace.
            </div>
          ) : (
            publishedVehicles.map((v) => (
              <div key={v.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {v.year} {v.make} {v.model} {v.variant || ""}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Stock #{v.stock_number} • {formatAud(v.total_price_cents)} Drive Away
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFbVehicle(v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Post to FB</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <FbMarketplaceModal
        vehicle={fbVehicle}
        dealershipName={dealershipName}
        onClose={() => setFbVehicle(null)}
      />
    </div>
  );
}
