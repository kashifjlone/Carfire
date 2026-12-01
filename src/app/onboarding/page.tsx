import React from "react";
import Link from "next/link";
import { Car, ArrowLeft } from "lucide-react";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";

export default function OnboardingPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto mb-8 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>

        <div className="flex items-center gap-2 font-black text-base">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <Car className="w-4 h-4" />
          </div>
          <span>Carfire Australia</span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto text-center mb-8">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
          Self-Serve Dealership Setup
        </h1>
        <p className="text-sm text-slate-500 mt-2">
          Provision your multi-tenant dealership workspace, ABN profile, and live storefront in 60 seconds.
        </p>
      </div>

      <OnboardingWizard />
    </div>
  );
}
