"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, X, CreditCard } from "lucide-react";
import type { SubscriptionNotice } from "@/lib/billing/subscription-notice";

export function SubscriptionNoticeBanner({ notice }: { notice: SubscriptionNotice | null }) {
  const [dismissed, setDismissed] = useState(false);

  if (!notice || dismissed) return null;

  const isCritical = notice.severity === "critical";

  return (
    <div
      role="alert"
      className={`px-6 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-3 shrink-0 border-b ${
        isCritical
          ? "bg-rose-600 text-white border-rose-700"
          : "bg-amber-100 dark:bg-amber-950/70 text-amber-950 dark:text-amber-200 border-amber-300 dark:border-amber-800"
      }`}
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          <strong className="font-black">{notice.title}:</strong> {notice.message}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href={notice.ctaHref}
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold transition ${
            isCritical
              ? "bg-white text-rose-700 hover:bg-rose-50"
              : "bg-slate-900 text-white hover:bg-slate-800"
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>{notice.ctaLabel}</span>
        </Link>
        {!isCritical && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss billing notice"
            className="p-1 rounded hover:bg-black/10 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
