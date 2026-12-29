"use client";

import React, { useEffect, useState } from "react";
import { Smartphone, X, Download, Share, PlusSquare, CheckCircle2 } from "lucide-react";
import {
  getDeferredInstallPrompt,
  setDeferredInstallPrompt,
  subscribeInstallPrompt,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa/install-prompt";

export function AppDownloadModal({ dealershipName }: { dealershipName?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => getDeferredInstallPrompt()
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const ua = window.navigator.userAgent || "";
    const iosMatch = /iPhone|iPad|iPod/i.test(ua);
    setIsIos(iosMatch);

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(Boolean(standalone));

    const unsubscribe = subscribeInstallPrompt(setDeferredPrompt);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      unsubscribe();
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res.outcome === "accepted") {
        setDeferredInstallPrompt(null);
        setIsOpen(false);
      }
    } catch {
      // ignore
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
      >
        <Smartphone className="w-3.5 h-3.5 text-blue-600" />
        <span>Mobile App</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 relative text-slate-900 dark:text-slate-100">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close app download modal"
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/app-icon?size=192"
                alt={dealershipName || "Carfire App"}
                className="w-12 h-12 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm"
              />
              <div>
                <h3 className="text-base font-black">
                  {dealershipName || "Carfire"} Mobile App
                </h3>
                <p className="text-xs text-slate-500">
                  Instant home-screen access for leads, stock &amp; QR window cards.
                </p>
              </div>
            </div>

            {isStandalone ? (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>App is already installed on this device!</span>
              </div>
            ) : isIos ? (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  Install on iPhone / iPad (Safari):
                </div>
                <ol className="space-y-2 text-slate-600 dark:text-slate-300">
                  <li className="flex items-center gap-2">
                    <Share className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      1. Tap the <strong>Share</strong> button at the bottom of Safari.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <PlusSquare className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      2. Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                </ol>
              </div>
            ) : deferredPrompt ? (
              <button
                type="button"
                onClick={handleInstall}
                className="w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Install App Now</span>
              </button>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  Install as a Real App (Android Chrome / Edge):
                </div>
                <p>
                  Open Chrome menu (<strong>⋮</strong>) → tap{" "}
                  <strong>Add to Home screen</strong> → choose{" "}
                  <strong>Install</strong> (not &ldquo;Create shortcut&rdquo;) so it installs
                  in your Android Apps list with full microphone support.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
