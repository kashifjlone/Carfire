"use client";

import React, { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import {
  getDeferredInstallPrompt,
  setDeferredInstallPrompt,
  subscribeInstallPrompt,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa/install-prompt";

export function PwaRegistrar() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => getDeferredInstallPrompt()
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Non-fatal in dev or restricted browsers
      });
    }

    const unsubscribe = subscribeInstallPrompt(setDeferredPrompt);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setDismissed(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      unsubscribe();
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!deferredPrompt || dismissed) return null;

  const handleInstall = async () => {
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredInstallPrompt(null);
      }
    } catch {
      setDismissed(true);
    }
  };

  return (
    <div className="fixed bottom-4 left-16 z-40 print:hidden flex items-center gap-2 bg-slate-900 dark:bg-slate-800 text-white px-3.5 py-2.5 rounded-2xl shadow-xl border border-slate-700 text-xs font-semibold">
      <button
        type="button"
        onClick={handleInstall}
        className="inline-flex items-center gap-2 hover:text-blue-300 transition"
      >
        <Download className="w-4 h-4 text-blue-400" />
        <span>Install App</span>
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss install prompt"
        className="p-1 text-slate-400 hover:text-white transition"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
