"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Copy, Check, ExternalLink, CheckCircle2, Settings, Megaphone } from "lucide-react";

export function GoogleAdsHubClient({
  publishedCount,
  gaMeasurementId,
}: {
  publishedCount: number;
  gaMeasurementId: string;
}) {
  const [copied, setCopied] = useState(false);
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://carfire-australia.vercel.app";

  const feedUrl = `${origin}/api/feeds/google-vehicles.xml`;

  const handleCopy = async () => {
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
        {/* Google Merchant Center Vehicle Feed */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-black">Google Vehicle Feed (Free &amp; Paid Ads)</h2>
              <p className="text-xs text-slate-500 mt-1">
                Sync {publishedCount} published vehicles to Google Merchant Center for free Google Search / Business Profile listings and paid Google Vehicle Ads.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              Free + Ads Ready
            </span>
          </div>

          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] truncate">
            /api/feeds/google-vehicles.xml
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied Feed URL" : "Copy Google Feed URL"}</span>
            </button>
            <a
              href="/api/feeds/google-vehicles.xml"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <span>Preview XML</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Google Tag / GA4 */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <Megaphone className="w-4 h-4 text-amber-500" />
                <span>Google Analytics 4 / Google Ads Tag</span>
              </div>
              {gaMeasurementId ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Active: {gaMeasurementId}</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  Not Configured
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Connect your <code className="font-mono">G-XXXXXXXXXX</code> or <code className="font-mono">AW-XXXXXXXXX</code> ID in Branding &amp; Identity to track conversions on your storefront &amp; vehicle pages.
            </p>
          </div>

          <Link
            href="/admin/settings"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{gaMeasurementId ? "Update Google Tag ID" : "Connect Google Tag ID"}</span>
          </Link>
        </div>
      </div>

      {/* Quick Setup Guide */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-black">How to Launch Google Vehicle Listings</h3>
        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
          <li>Open Google Merchant Center and enable <strong>Vehicle Listings</strong> (Australia).</li>
          <li>Add a Scheduled Feed and paste your dealer domain&apos;s <code className="font-mono">/api/feeds/google-vehicles.xml</code> URL.</li>
          <li>Link your Google Business Profile for free organic listings, or connect Google Ads for paid Vehicle Ads campaigns.</li>
        </ol>
      </div>
    </div>
  );
}
