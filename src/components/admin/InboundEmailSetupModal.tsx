"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Inbox,
  Copy,
  Check,
  Globe,
  Forward,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { buildDealershipInboundConfig } from "@/lib/crm/inbound-email";

interface InboundEmailSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  dealershipName?: string;
  dealershipSlug?: string;
  primaryDomain?: string | null;
  platformInboundDomain?: string;
}

export function InboundEmailSetupModal({
  isOpen,
  onClose,
  dealershipName = "Your Dealership",
  dealershipSlug = "dealership",
  primaryDomain,
  platformInboundDomain = "inbound.carfire.co.uk",
}: InboundEmailSetupModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewDomain, setPreviewDomain] = useState(primaryDomain || "");

  const config = useMemo(
    () =>
      buildDealershipInboundConfig({
        dealershipSlug,
        primaryDomain: previewDomain || primaryDomain,
        platformInboundDomain,
      }),
    [dealershipSlug, previewDomain, primaryDomain, platformInboundDomain]
  );

  if (!isOpen) return null;

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inbound-email-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Inbox className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="inbound-email-modal-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate"
              >
                CRM Email Inbox &amp; Custom Domain Routing
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500">
                Receive client email replies directly inside {dealershipName}&apos;s CRM threads.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close email inbox setup"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs flex-1 min-h-0">
          {/* Tier 1: Ready Immediately */}
          <div className="p-4 rounded-2xl border border-violet-200 dark:border-violet-900/70 bg-violet-50/50 dark:bg-violet-950/20 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 font-extrabold text-violet-900 dark:text-violet-200 text-xs">
                <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                <span>Option 1: Built-In Dealership Inbox (Zero DNS Setup)</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                Active by Default
              </span>
            </div>

            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Every email you send from the CRM automatically sets a tracked{" "}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-800 text-[11px] font-mono">
                Reply-To
              </code>{" "}
              for this dealership. Any cold buyer email sent to the address below also creates a new
              CRM lead automatically:
            </p>

            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-violet-200/80 dark:border-violet-800/70">
              <code className="font-mono font-bold text-violet-700 dark:text-violet-300 truncate">
                {config.platformInboundAddress}
              </code>
              <button
                type="button"
                onClick={() => void copyValue("tier1", config.platformInboundAddress)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold transition shrink-0"
              >
                {copiedKey === "tier1" ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Tier 2: Auto-Forwarding from Existing Dealership Email */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-slate-100 text-xs">
              <Forward className="w-3.5 h-3.5 text-blue-600" />
              <span>Option 2: Forward Your Own Email (Gmail / Microsoft 365)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Keep your existing company email (e.g.{" "}
              <code className="font-mono text-[11px]">
                sales@{config.rootDomain || "yourdealership.com.au"}
              </code>
              ) on Gmail or Outlook without touching DNS:
            </p>
            <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 pl-1">
              <li>
                Open Gmail Settings → <strong>Forwarding &amp; POP/IMAP</strong> (or Outlook Rules).
              </li>
              <li>
                Add forwarding address:{" "}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-semibold">
                  {config.platformInboundAddress}
                </code>
              </li>
              <li>
                Every client email to your sales inbox appears automatically in{" "}
                <strong>Leads &amp; CRM</strong>.
              </li>
            </ol>
          </div>

          {/* Tier 3: Custom Branded Subdomain (White-Label MX) */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-slate-100 text-xs">
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span>Option 3: White-Label Custom Domain (Subdomain MX)</span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3 h-3" />
                <span>Main inbox stays untouched</span>
              </span>
            </div>

            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Use a dedicated <code className="font-mono text-[11px]">crm.</code> subdomain so your
              main company inbox stays on Google Workspace / Microsoft 365 while all CRM replies stay
              on your own domain.
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                Dealership Domain:
              </label>
              <input
                type="text"
                value={previewDomain}
                onChange={(e) => setPreviewDomain(e.target.value)}
                placeholder="e.g. southernautos.com.au"
                className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
              />
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100/80 dark:bg-slate-800 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2 font-bold">Type</th>
                    <th className="px-3 py-2 font-bold">Host / Name</th>
                    <th className="px-3 py-2 font-bold">Value / Mail Server</th>
                    <th className="px-3 py-2 font-bold">Priority</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  <tr>
                    <td className="px-3 py-2 font-bold text-blue-600">MX</td>
                    <td className="px-3 py-2">
                      {config.customInboundSubdomain || "crm.yourdealership.com.au"}
                    </td>
                    <td className="px-3 py-2 flex items-center justify-between gap-2">
                      <span>inbound.brevo.com</span>
                      <button
                        type="button"
                        onClick={() => void copyValue("mx", "inbound.brevo.com")}
                        className="text-[10px] font-sans font-bold text-blue-600 hover:underline shrink-0"
                      >
                        {copiedKey === "mx" ? "Copied" : "Copy"}
                      </button>
                    </td>
                    <td className="px-3 py-2">10</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
