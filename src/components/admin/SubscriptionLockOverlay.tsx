"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, CreditCard } from "lucide-react";
import type { SubscriptionLockResult } from "@/lib/billing/subscription-lock";

export function SubscriptionLockOverlay({ lock }: { lock: SubscriptionLockResult }) {
  const pathname = usePathname();

  // Keep /admin/billing accessible so the dealer can renew or confirm bank transfer
  if (!lock.locked || pathname.startsWith("/admin/billing")) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-6 text-white"
    >
      <div className="max-w-md w-full bg-slate-900 border border-rose-800/60 rounded-3xl p-8 text-center space-y-5 shadow-2xl">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-black">Subscription Expired / Locked</h2>
        <p className="text-sm text-slate-300 leading-relaxed">{lock.reason}</p>
        <Link
          href="/admin/billing"
          className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition shadow-sm"
        >
          <CreditCard className="w-4 h-4" />
          <span>Go to Billing &amp; Renew Plan</span>
        </Link>
      </div>
    </div>
  );
}
