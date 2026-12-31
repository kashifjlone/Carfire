"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Unlink,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldCheck,
  Copy,
  Check,
  Power,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import {
  connectWhatsAppCloudAction,
  disconnectWhatsAppCloudAction,
  toggleWhatsAppMessagingAction,
} from "@/lib/whatsapp/actions";
import type {
  WhatsAppConnectionSummary,
  WhatsAppConversationSummary,
} from "@/lib/whatsapp/service";

interface WhatsAppCloudCardProps {
  initialConnection: WhatsAppConnectionSummary | null;
  initialConversations: WhatsAppConversationSummary[];
  webhookUrl: string;
  canManageConnection: boolean;
}

export function WhatsAppCloudCard({
  initialConnection,
  initialConversations,
  webhookUrl,
  canManageConnection,
}: WhatsAppCloudCardProps) {
  const router = useRouter();
  const [connection, setConnection] = useState<WhatsAppConnectionSummary | null>(
    initialConnection
  );
  const [wabaId, setWabaId] = useState(initialConnection?.wabaId || "");
  const [phoneNumberId, setPhoneNumberId] = useState(
    initialConnection?.phoneNumberId || ""
  );
  const [accessToken, setAccessToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(!initialConnection);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setNotice(null);
    setSaving(true);

    const res = await connectWhatsAppCloudAction({
      wabaId,
      phoneNumberId,
      accessToken,
    });
    setSaving(false);

    if (!res.success || !res.connection) {
      setError(res.error || "Could not connect WhatsApp Business Cloud API.");
      return;
    }

    setConnection(res.connection);
    setAccessToken("");
    setShowGuide(false);
    setNotice(
      `Connected ${res.connection.verifiedName || res.connection.displayPhoneNumber || "WhatsApp Business"} successfully!`
    );
    router.refresh();
  };

  const handleToggle = async () => {
    if (!connection || toggling) return;
    setError(null);
    setNotice(null);
    setToggling(true);
    const nextEnabled = !connection.messagingEnabled;
    const res = await toggleWhatsAppMessagingAction(nextEnabled);
    setToggling(false);

    if (!res.success) {
      setError(res.error || "Failed to update WhatsApp status.");
      return;
    }

    setConnection({ ...connection, messagingEnabled: nextEnabled });
    setNotice(
      nextEnabled
        ? "Official 2-Way WhatsApp Cloud API resumed."
        : "WhatsApp Cloud API paused — CRM will temporarily fall back to wa.me links."
    );
    router.refresh();
  };

  const handleDisconnect = async () => {
    if (!connection || disconnecting) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Disconnect Official WhatsApp Business Cloud API? Your CRM will fall back to wa.me click-to-chat links."
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    setDisconnecting(true);
    const res = await disconnectWhatsAppCloudAction();
    setDisconnecting(false);

    if (!res.success) {
      setError(res.error || "Failed to disconnect WhatsApp Business.");
      return;
    }

    setConnection(null);
    setWabaId("");
    setPhoneNumberId("");
    setAccessToken("");
    setNotice("WhatsApp Business Cloud API disconnected.");
    router.refresh();
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#25D366]/15 text-emerald-700 dark:text-emerald-300">
              <WhatsAppIcon className="w-3 h-3" />
              <span>Official WhatsApp Cloud API</span>
            </span>
            {connection?.status === "connected" && connection.messagingEnabled ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#25D366] text-white">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-100 animate-pulse" />
                <span>Live 2-Way Active</span>
              </span>
            ) : connection ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                Paused (wa.me fallback)
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Not Connected (Using wa.me)
              </span>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
            WhatsApp Business Cloud API → 2-Way In-App Chat
          </h3>
          <p className="text-xs text-slate-500">
            Receive buyer WhatsApp messages, photos &amp; PDFs directly inside Carfire CRM and
            reply in real time without leaving the app (uses your existing Meta App webhook).
          </p>
        </div>

        {connection && canManageConnection && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggle()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-xs transition disabled:opacity-50 ${
                connection.messagingEnabled
                  ? "border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  : "bg-[#25D366] hover:bg-[#1ebe5d] text-white"
              }`}
            >
              {toggling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Power className="w-3.5 h-3.5" />
              )}
              <span>
                {connection.messagingEnabled ? "Pause API" : "Resume Live Chat"}
              </span>
            </button>
          </div>
        )}
      </div>

      <div className="p-5 space-y-4 text-xs">
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {connection ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70">
                <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                  Verified Business Name
                </div>
                <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5 truncate">
                  {connection.verifiedName || "WhatsApp Business"}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Business Number
                </div>
                <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5 font-mono truncate">
                  {connection.displayPhoneNumber || connection.phoneNumberId}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Quality / Encryption
                </div>
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {connection.qualityRating || "Active"} • AES-256 Token
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span>WABA ID: {connection.wabaId}</span>
                <span>Phone ID: {connection.phoneNumberId}</span>
                {connection.lastInboundAt && (
                  <span>
                    Last inbound:{" "}
                    {new Date(connection.lastInboundAt).toLocaleString("en-AU")}
                  </span>
                )}
              </div>
              {canManageConnection && (
                <button
                  type="button"
                  disabled={disconnecting}
                  onClick={() => void handleDisconnect()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold transition disabled:opacity-50"
                >
                  {disconnecting ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Unlink className="w-3 h-3" />
                  )}
                  <span>Disconnect</span>
                </button>
              )}
            </div>
          </div>
        ) : canManageConnection ? (
          <form
            onSubmit={handleConnect}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="wa-waba-id"
                  className="block text-[11px] font-bold text-slate-700 dark:text-slate-200"
                >
                  WhatsApp Business Account ID (WABA ID)
                </label>
                <input
                  id="wa-waba-id"
                  type="text"
                  required
                  value={wabaId}
                  onChange={(e) => setWabaId(e.target.value)}
                  placeholder="e.g. 109876543210987"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="wa-phone-id"
                  className="block text-[11px] font-bold text-slate-700 dark:text-slate-200"
                >
                  Phone Number ID
                </label>
                <input
                  id="wa-phone-id"
                  type="text"
                  required
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="e.g. 112233445566778"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="wa-access-token"
                className="block text-[11px] font-bold text-slate-700 dark:text-slate-200"
              >
                Permanent System User Access Token
              </label>
              <input
                id="wa-access-token"
                type="password"
                required
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="EAAG... (encrypted with AES-256-GCM before storage)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Verified against Meta Graph API &amp; encrypted at rest</span>
              </span>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-extrabold shadow-xs transition disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <WhatsAppIcon className="w-3.5 h-3.5" />
                )}
                <span>Verify &amp; Connect WhatsApp</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-500">
            Ask a dealership Owner, Admin, or Manager to connect WhatsApp Business Cloud API.
          </div>
        )}

        {/* Recent WhatsApp Threads */}
        {initialConversations.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-700 dark:text-slate-200">
                Recent Official WhatsApp Threads
              </span>
              <span className="text-[10.5px] text-slate-400">
                Latest {initialConversations.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {initialConversations.map((conv) => (
                <div
                  key={conv.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase bg-[#25D366]/15 text-emerald-700 dark:text-emerald-300">
                        <WhatsAppIcon className="w-2.5 h-2.5" />
                        <span>WhatsApp</span>
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {conv.participantName || conv.participantPhone || "Buyer"}
                      </span>
                      {conv.participantPhone && (
                        <span className="text-[10.5px] text-slate-400 font-mono">
                          {conv.participantPhone}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {conv.lastMessagePreview || "WhatsApp conversation active"} •{" "}
                      {new Date(conv.lastMessageAt).toLocaleString("en-AU")}
                    </div>
                  </div>
                  <Link
                    href={`/admin/leads/${conv.leadId}?tab=messages&channel=whatsapp`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-100 transition shrink-0"
                  >
                    <span>Reply in CRM</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Meta Dashboard Setup Guide */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                2-Min Meta Setup: Connect WhatsApp Business Account (Same Webhook URL)
              </span>
            </span>
            {showGuide ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {showGuide && (
            <div className="p-4 space-y-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <ol className="list-decimal list-inside space-y-1.5">
                <li>
                  In your existing Meta App on <strong>developers.facebook.com</strong>, add{" "}
                  <strong>WhatsApp</strong> → copy your <strong>WABA ID</strong> and{" "}
                  <strong>Phone Number ID</strong> from <em>API Setup</em>.
                </li>
                <li>
                  Generate a <strong>Permanent System User Token</strong> in Meta Business
                  Settings with <code className="font-mono">whatsapp_business_messaging</code> &amp;{" "}
                  <code className="font-mono">whatsapp_business_management</code> permissions.
                </li>
                <li>
                  In <strong>Webhooks → WhatsApp Business Account</strong>, paste your existing
                  Carfire Callback URL &amp; Verify Token and subscribe to{" "}
                  <code className="font-mono">messages</code>:
                  <div className="mt-1 flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[10.5px] truncate">
                      {webhookUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyWebhook()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                    >
                      {copiedWebhook ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedWebhook ? "Copied!" : "Copy URL"}</span>
                    </button>
                  </div>
                </li>
                <li>
                  Paste the 3 values above and click <strong>Verify &amp; Connect WhatsApp</strong>{" "}
                  — incoming buyer WhatsApps now open automatically inside <strong>Leads &amp; CRM</strong>!
                </li>
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
