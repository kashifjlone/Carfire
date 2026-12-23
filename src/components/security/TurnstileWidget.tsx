"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, ShieldCheck, AlertTriangle } from "lucide-react";
import {
  isTurnstileSiteKeyConfigured,
  TURNSTILE_SCRIPT_URL,
} from "@/lib/security/turnstile";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: (errorCode?: string | number) => void;
      "timeout-callback"?: () => void;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "flexible" | "compact";
      appearance?: "always" | "execute" | "interaction-only";
      execution?: "render" | "execute";
      retry?: "auto" | "never";
      "retry-interval"?: number;
      "refresh-expired"?: "auto" | "manual" | "never";
    }
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileScriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileApi(): Promise<TurnstileApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Turnstile requires a browser environment"));
  }
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    let settled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (pollTimer) clearInterval(pollTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
    };

    const finishOk = () => {
      if (settled || !window.turnstile) return;
      settled = true;
      cleanup();
      resolve(window.turnstile);
    };

    const finishErr = (reason: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      turnstileScriptPromise = null;
      reject(new Error(reason));
    };

    // Fast poll guard against missed script load events (script preloaded in <head>)
    pollTimer = setInterval(() => {
      if (window.turnstile) {
        finishOk();
      }
    }, 25);

    timeoutTimer = setTimeout(() => {
      if (window.turnstile) {
        finishOk();
      } else {
        finishErr("Turnstile script timed out");
      }
    }, 12000);

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile"]'
    );

    if (existingScript) {
      existingScript.addEventListener("load", finishOk, { once: true });
      existingScript.addEventListener(
        "error",
        () => finishErr("Turnstile script failed to load"),
        { once: true }
      );
      if (window.turnstile) finishOk();
      return;
    }

    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.addEventListener("load", finishOk, { once: true });
    script.addEventListener(
      "error",
      () => finishErr("Turnstile script failed to load"),
      { once: true }
    );
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

interface TurnstileWidgetProps {
  onToken: (token: string) => void;
  onExpire?: () => void;
}

export function TurnstileWidget({ onToken, onExpire }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  // Store callbacks in refs so parent form re-renders (typing, state updates)
  // NEVER tear down and restart the Cloudflare Turnstile widget.
  const onTokenRef = useRef(onToken);
  const onExpireRef = useRef(onExpire);
  onTokenRef.current = onToken;
  onExpireRef.current = onExpire;

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
  const isConfigured = isTurnstileSiteKeyConfigured(siteKey);

  const [status, setStatus] = useState<"verifying" | "verified" | "error">(
    isConfigured ? "verifying" : "verified"
  );
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const handleRetry = useCallback(() => {
    setStatus("verifying");
    setErrorCode(null);
    onExpireRef.current?.();
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
        return;
      } catch {
        // Fall through to full re-mount
      }
    }
    setRetryCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      if (process.env.NODE_ENV === "development") {
        onTokenRef.current("dev-turnstile-token");
      }
      setStatus("verified");
      return;
    }

    let cancelled = false;
    setStatus("verifying");

    loadTurnstileApi()
      .then((api) => {
        if (cancelled || !containerRef.current) return;

        // Clean any previous widget instance before rendering fresh
        if (widgetIdRef.current) {
          try {
            api.remove(widgetIdRef.current);
          } catch {
            // Ignore already-removed widget
          }
          widgetIdRef.current = null;
        }

        // Call api.render() directly — Cloudflare explicitly forbids turnstile.ready() with async/defer scripts
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: siteKey,
          size: "flexible",
          appearance: "always",
          execution: "render",
          retry: "auto",
          "retry-interval": 1000,
          "refresh-expired": "auto",
          theme: "auto",
          callback: (token) => {
            if (cancelled) return;
            setErrorCode(null);
            setStatus("verified");
            onTokenRef.current(token);
          },
          "expired-callback": () => {
            if (cancelled) return;
            setStatus("verifying");
            onExpireRef.current?.();
          },
          "error-callback": (code) => {
            if (cancelled) return;
            setErrorCode(code ? String(code) : null);
            setStatus("error");
            onExpireRef.current?.();
          },
          "timeout-callback": () => {
            if (cancelled) return;
            setErrorCode("timeout");
            setStatus("error");
            onExpireRef.current?.();
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("error");
          onExpireRef.current?.();
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup errors on fast unmount
        }
        widgetIdRef.current = null;
      }
    };
  }, [isConfigured, siteKey, retryCount]);

  return (
    <div className="space-y-1.5">
      {isConfigured ? (
        <div ref={containerRef} data-testid="turnstile-widget" />
      ) : process.env.NODE_ENV !== "development" ? (
        <div className="text-[11px] text-amber-600 dark:text-amber-400">
          Turnstile verification unavailable (missing NEXT_PUBLIC_TURNSTILE_SITE_KEY).
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5">
          {isConfigured && status === "verifying" ? (
            <>
              <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0" />
              <span>Verifying Cloudflare Turnstile security check...</span>
            </>
          ) : isConfigured && status === "error" ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="text-amber-600 dark:text-amber-400">
                Security check slow or interrupted{errorCode ? ` (${errorCode})` : ""}.
              </span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {isConfigured
                  ? "Verified by Cloudflare Turnstile"
                  : "Protected by Cloudflare Turnstile anti-spam verification"}
              </span>
            </>
          )}
        </div>

        {isConfigured && status === "error" && (
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        )}
      </div>
    </div>
  );
}

