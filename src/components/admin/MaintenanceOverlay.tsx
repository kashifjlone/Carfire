"use client";

import React from "react";
import { Wrench } from "lucide-react";
import type { MaintenanceState } from "@/lib/super-admin/maintenance";

export function MaintenanceOverlay({ state }: { state: MaintenanceState }) {
  if (!state.enabled) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-6 text-white"
    >
      <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto">
          <Wrench className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-black">Scheduled Maintenance in Progress</h2>
        <p className="text-sm text-slate-300 leading-relaxed">{state.message}</p>
        <p className="text-[11px] text-slate-500">
          Your public storefront and buyer leads remain safe. Please refresh in a few minutes.
        </p>
      </div>
    </div>
  );
}
