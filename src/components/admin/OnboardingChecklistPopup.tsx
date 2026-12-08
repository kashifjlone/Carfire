"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Rocket, X, ArrowRight } from "lucide-react";

const STORAGE_KEY = "carfire_onboarding_dismissed_v1";

export interface OnboardingStatus {
  hasLogoOrColor: boolean;
  hasBankDetails: boolean;
  hasVehicles: boolean;
  hasTeam: boolean;
}

export function OnboardingChecklistPopup({ status }: { status: OnboardingStatus }) {
  const [isOpen, setIsOpen] = useState(false);

  const steps = [
    {
      label: "Customise Storefront Colors & Logo",
      done: status.hasLogoOrColor,
      href: "/admin/settings",
    },
    {
      label: "Add ABN, Dealer Licence & Bank EFT Details",
      done: status.hasBankDetails,
      href: "/admin/settings",
    },
    {
      label: "Add or Import Your First Vehicle",
      done: status.hasVehicles,
      href: "/admin/inventory",
    },
    {
      label: "Invite Sales Staff & Set Discount Caps",
      done: status.hasTeam,
      href: "/admin/team",
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const dismissed = window.localStorage.getItem(STORAGE_KEY) === "1";
    if (!dismissed && completedCount < steps.length) {
      setIsOpen(true);
    }
  }, [completedCount, steps.length]);

  const handleClose = () => {
    setIsOpen(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, "1");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 transition"
      >
        <Rocket className="w-3.5 h-3.5" />
        <span>
          Setup ({completedCount}/{steps.length})
        </span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 relative text-slate-900 dark:text-slate-100">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close onboarding checklist"
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                <Rocket className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black">Welcome to Carfire DMS</h3>
                <p className="text-xs text-slate-500">
                  Complete these {steps.length} quick steps to launch your dealership storefront.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {steps.map((step) => (
                <Link
                  key={step.label}
                  href={step.href}
                  onClick={handleClose}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-800 transition text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {step.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <span className={step.done ? "line-through text-slate-400" : "font-bold"}>
                      {step.label}
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </Link>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
