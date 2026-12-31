"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Share2,
  Copy,
  Check,
  ExternalLink,
  Megaphone,
  CheckCircle2,
  Settings,
  Send,
  Zap,
  AlertCircle,
  Unlink,
  RefreshCw,
  Loader2,
  Clock,
  ChevronDown,
  ChevronUp,
  Info,
  Inbox,
  Users,
  MessagesSquare,
  Instagram,
  Lock,
  Sparkles,
  ArrowRight,
  Crown,
} from "lucide-react";
import type { MetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import type { Vehicle } from "@/lib/types/inventory";
import { formatAud } from "@/lib/utils";
import { FbMarketplaceModal } from "@/components/admin/FbMarketplaceModal";
import { SocialPostComposerModal } from "@/components/admin/SocialPostComposerModal";
import { WhatsAppCloudCard } from "@/components/admin/WhatsAppCloudCard";
import type {
  WhatsAppConnectionSummary,
  WhatsAppConversationSummary,
} from "@/lib/whatsapp/service";
import type {
  MetaLeadAdEventItem,
  SocialConnectionSummary,
  SocialConversationSummary,
  SocialPostLogItem,
} from "@/lib/social/service";
import type { SocialPlatform } from "@/lib/social/caption-builder";
import {
  disconnectMetaSocialAction,
  selectPendingMetaPageAction,
  syncRecentMetaLeadAdsAction,
  toggleMetaLeadAdsSyncAction,
  toggleMetaMessagingSyncAction,
  updateSocialAutoPostSettingsAction,
  type SafePendingMetaPage,
} from "@/lib/social/actions";

const META_ERROR_MESSAGES: Record<string, string> = {
  not_configured:
    "Meta App credentials (META_APP_ID & META_APP_SECRET) are not configured on the server yet. Open the Setup Guide below to enable 1-click dealer connections.",
  cancelled: "Facebook & Instagram connection was cancelled before authorization completed.",
  invalid_callback: "Incomplete callback received from Meta. Please try connecting again.",
  invalid_state: "Security verification expired or mismatched. Please click Connect again.",
  tenant_mismatch: "Session changed during login. Please log in to your dealership and try again.",
  forbidden: "Only Dealership Owners, Admins, or Managers can connect social accounts.",
  support_view: "Connecting social pages is disabled in Read-Only Support View.",
  no_pages:
    "No Facebook Pages were returned for your Facebook profile. Make sure you are an Admin of your dealership's Facebook Page and ticked it during Meta login.",
  plan_locked:
    "Meta Social Suite requires the Growth or Scale plan (or a Super Admin override). Upgrade in Billing to connect Facebook & Instagram.",
  save_failed: "Could not save your Facebook Page connection. Please try again.",
  exchange_failed:
    "Meta token exchange failed. Check that your Callback URL is whitelisted in Meta App → Facebook Login Settings.",
};

interface SocialMediaHubClientProps {
  publishedVehicles: Vehicle[];
  dealershipName: string;
  dealershipSlug?: string | null;
  primaryDomain?: string | null;
  metaPixelId: string;
  initialConnection: SocialConnectionSummary | null;
  initialPostLogs: SocialPostLogItem[];
  initialLeadAdEvents: MetaLeadAdEventItem[];
  initialConversations: SocialConversationSummary[];
  initialWhatsAppConnection?: WhatsAppConnectionSummary | null;
  initialWhatsAppConversations?: WhatsAppConversationSummary[];
  pendingPages: SafePendingMetaPage[];
  metaAppConfigured: boolean;
  metaWebhookVerifyConfigured: boolean;
  canManageConnection: boolean;
  metaConnectedFlag?: boolean;
  metaErrorCode?: string | null;
  preselectedVehicleId?: string | null;
  metaSocialAccess?: MetaSocialSuiteAccess;
}

export function SocialMediaHubClient({
  publishedVehicles,
  dealershipName,
  dealershipSlug,
  primaryDomain,
  metaPixelId,
  initialConnection,
  initialPostLogs,
  initialLeadAdEvents,
  initialConversations,
  initialWhatsAppConnection = null,
  initialWhatsAppConversations = [],
  pendingPages: initialPendingPages,
  metaAppConfigured,
  metaWebhookVerifyConfigured,
  canManageConnection,
  metaConnectedFlag = false,
  metaErrorCode = null,
  preselectedVehicleId = null,
  metaSocialAccess,
}: SocialMediaHubClientProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [fbMarketplaceVehicle, setFbMarketplaceVehicle] = useState<Vehicle | null>(null);
  const [composerVehicle, setComposerVehicle] = useState<Vehicle | null>(null);

  const [connection, setConnection] = useState<SocialConnectionSummary | null>(
    initialConnection
  );
  const [pendingPages, setPendingPages] = useState<SafePendingMetaPage[]>(
    initialPendingPages
  );
  const [selectingPageId, setSelectingPageId] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  // Phase 2: Lead Ads Webhook Sync state
  const [togglingLeadAds, setTogglingLeadAds] = useState(false);
  const [syncingLeadAds, setSyncingLeadAds] = useState(false);
  const [leadAdsMessage, setLeadAdsMessage] = useState<string | null>(null);
  const [leadAdsError, setLeadAdsError] = useState<string | null>(null);
  const [leadAdsNeedsUpgrade, setLeadAdsNeedsUpgrade] = useState(false);
  const [showWebhookGuide, setShowWebhookGuide] = useState(!metaWebhookVerifyConfigured);

  // Phase 3: Messenger & Instagram DM Inbox Sync state
  const [togglingMessaging, setTogglingMessaging] = useState(false);
  const [messagingMsg, setMessagingMsg] = useState<string | null>(null);
  const [messagingError, setMessagingError] = useState<string | null>(null);
  const [messagingNeedsUpgrade, setMessagingNeedsUpgrade] = useState(false);
  const [showMessagingGuide, setShowMessagingGuide] = useState(false);

  // Auto-post settings state
  const [autoPostOnPublish, setAutoPostOnPublish] = useState<boolean>(
    initialConnection?.autoPostOnPublish ?? false
  );
  const [autoPostTargets, setAutoPostTargets] = useState<SocialPlatform[]>(
    initialConnection?.autoPostTargets ?? ["facebook"]
  );
  const [defaultHashtags, setDefaultHashtags] = useState<string>(
    initialConnection?.defaultHashtags ?? "#UsedCarsAustralia #DriveAway #CarSales"
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(
    metaErrorCode ? META_ERROR_MESSAGES[metaErrorCode] || "Could not connect Meta account." : null
  );
  const [showSetupGuide, setShowSetupGuide] = useState(!metaAppConfigured);

  useEffect(() => {
    setConnection(initialConnection);
    if (initialConnection) {
      setAutoPostOnPublish(initialConnection.autoPostOnPublish);
      setAutoPostTargets(initialConnection.autoPostTargets);
      setDefaultHashtags(initialConnection.defaultHashtags);
    }
  }, [initialConnection]);

  // If navigated with ?vehicle=<id> from Inventory Manage modal, open Social Composer automatically
  useEffect(() => {
    if (!preselectedVehicleId || !connection) return;
    const match = publishedVehicles.find((v) => v.id === preselectedVehicleId);
    if (match) {
      setComposerVehicle(match);
    }
  }, [preselectedVehicleId, connection, publishedVehicles]);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://carfire.co.uk";

  const feedUrl = `${origin}/api/feeds/facebook-aia.xml`;
  const callbackUrl = `${origin}/api/admin/social/meta/callback`;
  const webhookUrl = `${origin}/api/webhooks/meta`;

  const handleCopy = async (text: string, which: "feed" | "callback" | "webhook") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "feed") {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else if (which === "callback") {
        setCopiedCallback(true);
        setTimeout(() => setCopiedCallback(false), 2000);
      } else {
        setCopiedWebhook(true);
        setTimeout(() => setCopiedWebhook(false), 2000);
      }
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleLeadAds = async () => {
    if (!connection || togglingLeadAds) return;
    const nextEnabled = !connection.leadAdsEnabled;
    setTogglingLeadAds(true);
    setLeadAdsError(null);
    setLeadAdsMessage(null);
    setLeadAdsNeedsUpgrade(false);

    const res = await toggleMetaLeadAdsSyncAction(nextEnabled);
    setTogglingLeadAds(false);
    if (!res.success) {
      setLeadAdsError(res.error || "Could not update Lead Ads webhook subscription.");
      if (res.needsPermissionUpgrade) setLeadAdsNeedsUpgrade(true);
      return;
    }

    setConnection((prev) =>
      prev
        ? {
            ...prev,
            leadAdsEnabled: nextEnabled,
            leadAdsSubscribedAt: nextEnabled ? new Date().toISOString() : null,
          }
        : prev
    );
    setLeadAdsMessage(
      nextEnabled
        ? "Real-time Facebook & Instagram Lead Ads sync is now active!"
        : "Lead Ads real-time webhook sync paused."
    );
    router.refresh();
  };

  const handleSyncMissedLeads = async () => {
    if (!connection || syncingLeadAds) return;
    setSyncingLeadAds(true);
    setLeadAdsError(null);
    setLeadAdsMessage(null);
    setLeadAdsNeedsUpgrade(false);

    const res = await syncRecentMetaLeadAdsAction();
    setSyncingLeadAds(false);
    if (!res.success) {
      setLeadAdsError(res.error || "Could not sync recent Lead Ads.");
      if (res.needsPermissionUpgrade) setLeadAdsNeedsUpgrade(true);
      return;
    }

    setLeadAdsMessage(
      res.ingested > 0
        ? `Synced ${res.ingested} new ${res.ingested === 1 ? "lead" : "leads"} into CRM (checked ${res.formsChecked} ${res.formsChecked === 1 ? "form" : "forms"}, ${res.duplicates} already imported).`
        : `Checked ${res.formsChecked} Lead Ad ${res.formsChecked === 1 ? "form" : "forms"} — CRM is already up to date (${res.duplicates} already synced).`
    );
    router.refresh();
  };

  const handleToggleMessaging = async () => {
    if (!connection || togglingMessaging) return;
    const nextEnabled = !connection.messagingEnabled;
    setTogglingMessaging(true);
    setMessagingError(null);
    setMessagingMsg(null);
    setMessagingNeedsUpgrade(false);

    const res = await toggleMetaMessagingSyncAction(nextEnabled);
    setTogglingMessaging(false);
    if (!res.success) {
      setMessagingError(res.error || "Could not update Messenger & IG DM subscription.");
      if (res.needsPermissionUpgrade) setMessagingNeedsUpgrade(true);
      return;
    }

    setConnection((prev) =>
      prev
        ? {
            ...prev,
            messagingEnabled: nextEnabled,
            messagingSubscribedAt: nextEnabled ? new Date().toISOString() : null,
          }
        : prev
    );
    setMessagingMsg(
      nextEnabled
        ? "Live Facebook Messenger & Instagram DMs are now connected to your CRM Inbox!"
        : "Messenger & Instagram DM webhook sync paused."
    );
    router.refresh();
  };

  const handleSelectPendingPage = async (pageId: string) => {
    setSelectingPageId(pageId);
    setActionError(null);
    const res = await selectPendingMetaPageAction(pageId);
    setSelectingPageId(null);
    if (!res.success || !res.connection) {
      setActionError(res.error || "Could not connect selected Facebook Page.");
      return;
    }
    setConnection(res.connection);
    setPendingPages([]);
    router.replace("/admin/marketing/social?meta_connected=1");
    router.refresh();
  };

  const handleToggleAutoTarget = (platform: SocialPlatform) => {
    if (platform === "instagram" && !connection?.instagramAccountId) return;
    setAutoPostTargets((prev) => {
      if (prev.includes(platform)) {
        if (prev.length === 1) return prev; // Keep at least 1 selected
        return prev.filter((p) => p !== platform);
      }
      return [...prev, platform];
    });
  };

  const handleSaveAutoPostSettings = async () => {
    setSavingSettings(true);
    setActionError(null);
    setSettingsSavedMsg(null);
    const res = await updateSocialAutoPostSettingsAction({
      autoPostOnPublish,
      autoPostTargets,
      defaultHashtags,
    });
    setSavingSettings(false);
    if (!res.success) {
      setActionError(res.error || "Failed to save auto-post settings.");
      return;
    }
    setSettingsSavedMsg("Auto-post settings saved!");
    setTimeout(() => setSettingsSavedMsg(null), 3000);
    router.refresh();
  };

  const handleDisconnect = async () => {
    if (!confirm("Disconnect your Facebook Page & Instagram account from Carfire?")) return;
    setDisconnecting(true);
    setActionError(null);
    const res = await disconnectMetaSocialAction();
    setDisconnecting(false);
    if (!res.success) {
      setActionError(res.error || "Could not disconnect account.");
      return;
    }
    setConnection(null);
    router.refresh();
  };

  if (metaSocialAccess && !metaSocialAccess.enabled) {
    const isAdminDisabled = metaSocialAccess.source === "override_off";
    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-blue-600 via-pink-600 to-purple-600" />
          <div className="p-6 sm:p-10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 via-pink-600 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-md">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[10px] font-bold uppercase tracking-wider">
                    <Crown className="w-3 h-3" />
                    <span>
                      {isAdminDisabled ? "Access Paused" : "Growth & Scale Feature"}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    {isAdminDisabled
                      ? "Meta Social Suite is currently disabled"
                      : "Unlock Meta Social Suite for your dealership"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                    {metaSocialAccess.reason ||
                      `Upgrade from ${metaSocialAccess.planName} to publish vehicles to Facebook & Instagram, capture Lead Ads automatically, and reply to Messenger & IG DMs inside your CRM.`}
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                <Link
                  href="/admin/billing#available-plans"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-blue-600 via-pink-600 to-purple-600 hover:opacity-95 text-white text-xs sm:text-sm font-black shadow-md transition w-full sm:w-auto"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isAdminDisabled ? "View Billing & Plans" : "Upgrade to Growth"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Share2 className="w-4 h-4" />
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  1-Click FB &amp; IG Publishing
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Auto-post new arrivals as carousels with ACL s 48 drive-away pricing directly to your Page &amp; Instagram Business account.
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-pink-100 dark:bg-pink-950/60 text-pink-600 dark:text-pink-400 flex items-center justify-center">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Instant Lead Ads → CRM
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Every Facebook &amp; Instagram Lead Ad lands in your CRM pipeline in real time with automatic staff assignment &amp; vehicle matching.
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <MessagesSquare className="w-4 h-4" />
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Messenger &amp; IG DM Inbox
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Reply to buyer Facebook Messenger &amp; Instagram DMs alongside Live Chat, SMS, WhatsApp, Email &amp; Voice Calls in one workspace.
                </p>
              </div>
            </div>

            {!isAdminDisabled && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Current Plan: {metaSocialAccess.planName}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Included on <strong>Growth ($349/mo)</strong> and <strong>Scale ($549/mo)</strong> plans (excl. 10% GST).
                  </div>
                </div>
                <Link
                  href="/admin/billing#available-plans"
                  className="font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  <span>Compare Plans</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {metaSocialAccess && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
          <div className="flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>
              {metaSocialAccess.source === "override_on"
                ? `Meta Social Suite unlocked by Carfire Admin (override on ${metaSocialAccess.planName})`
                : `Meta Social Suite included in your ${metaSocialAccess.planName}`}
            </span>
          </div>
          {metaSocialAccess.source === "override_on" && (
            <span className="px-2 py-0.5 rounded-full bg-pink-100 dark:bg-pink-950/60 border border-pink-200 dark:border-pink-800 text-pink-700 dark:text-pink-300 font-bold text-[10px]">
              Admin Override Active
            </span>
          )}
        </div>
      )}

      {/* Status Feedback Banners */}
      {metaConnectedFlag && connection && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Connected to <strong>{connection.facebookPageName}</strong>
            {connection.instagramUsername ? ` & Instagram @${connection.instagramUsername}` : ""}!
            You can now publish vehicles directly in 1 click or turn on Auto-Post.
          </span>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Multi-Page Picker (shown when dealer manages 2+ Facebook Pages) */}
      {pendingPages.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border-2 border-blue-500 rounded-2xl p-5 shadow-md space-y-4">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Choose Your Dealership&apos;s Facebook Page
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Your Facebook account manages multiple pages. Select which page belongs to{" "}
              <strong>{dealershipName}</strong>:
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pendingPages.map((page) => (
              <button
                key={page.facebookPageId}
                type="button"
                disabled={selectingPageId !== null}
                onClick={() => void handleSelectPendingPage(page.facebookPageId)}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left transition disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {page.facebookPagePictureUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={page.facebookPagePictureUrl}
                      alt={page.facebookPageName}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                      {page.facebookPageName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-black truncate">{page.facebookPageName}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {page.instagramUsername
                        ? `Linked IG: @${page.instagramUsername}`
                        : "Facebook Page only (no IG linked)"}
                    </div>
                  </div>
                </div>
                {selectingPageId === page.facebookPageId ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold shrink-0">
                    Select
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Phase 1 Hero Card: Facebook Page & Instagram Direct Connection */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-5 bg-gradient-to-r from-blue-600 via-indigo-600 to-pink-600 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-extrabold uppercase tracking-wider">
              <Zap className="w-3 h-3" />
              <span>Phase 1 • Direct Page Publishing</span>
            </div>
            <h2 className="text-base sm:text-lg font-black">
              Facebook Page &amp; Instagram Business Connection
            </h2>
            <p className="text-xs text-blue-100 max-w-xl">
              Connect your dealership&apos;s Facebook Page &amp; linked Instagram Business account
              once to publish vehicle carousels in 1 click or automatically whenever new stock goes
              live.
            </p>
          </div>

          {canManageConnection && (
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/api/admin/social/meta/connect"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-blue-50 text-xs font-extrabold shadow-md transition"
              >
                {connection ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                    <span>Switch / Reconnect Page</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Connect Facebook &amp; Instagram</span>
                  </>
                )}
              </a>
            </div>
          )}
        </div>

        {/* Connected State Details + Auto-Post Controls */}
        {connection ? (
          <div className="p-5 space-y-5">
            {connection.status === "expired" && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-between gap-2">
                <span>
                  Your Meta Page session expired. Click &ldquo;Switch / Reconnect Page&rdquo; above
                  to refresh access.
                </span>
              </div>
            )}

            {/* Connected Accounts Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Facebook Page Badge */}
              <div className="p-3.5 rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {connection.facebookPagePictureUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={connection.facebookPagePictureUrl}
                      alt={connection.facebookPageName}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-blue-200"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                      f
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">
                      Facebook Page Connected
                    </div>
                    <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {connection.facebookPageName}
                    </div>
                  </div>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              </div>

              {/* Instagram Account Badge */}
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                  connection.instagramAccountId
                    ? "border-pink-200/80 dark:border-pink-900/60 bg-pink-50/50 dark:bg-pink-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {connection.instagramProfilePictureUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={connection.instagramProfilePictureUrl}
                      alt={connection.instagramUsername || "Instagram"}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-pink-200"
                    />
                  ) : (
                    <div
                      className={`w-10 h-10 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                        connection.instagramAccountId
                          ? "bg-gradient-to-tr from-amber-500 via-pink-600 to-purple-600 text-white"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-500"
                      }`}
                    >
                      IG
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase text-pink-600 dark:text-pink-400">
                      {connection.instagramAccountId
                        ? "Instagram Business Linked"
                        : "Instagram Not Linked Yet"}
                    </div>
                    <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {connection.instagramUsername
                        ? `@${connection.instagramUsername}`
                        : "Link IG Business in FB Page Settings"}
                    </div>
                  </div>
                </div>
                {connection.instagramAccountId && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                )}
              </div>
            </div>

            {/* Auto-Post on Vehicle Publish Settings */}
            {canManageConnection && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-500" />
                      <span>Auto-Post When a Vehicle Is Published</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Automatically publish newly published vehicles (with ACL Drive-Away price,
                      gallery photos &amp; direct VDP link) to your selected channels.
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={autoPostOnPublish}
                      onChange={(e) => setAutoPostOnPublish(e.target.checked)}
                      className="w-4 h-4 rounded accent-blue-600"
                    />
                    <span className="font-bold">
                      {autoPostOnPublish ? "Enabled" : "Disabled"}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Auto-Post Channels
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleAutoTarget("facebook")}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                          autoPostTargets.includes("facebook")
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Facebook Page
                      </button>
                      <button
                        type="button"
                        disabled={!connection.instagramAccountId}
                        onClick={() => handleToggleAutoTarget("instagram")}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition disabled:opacity-45 ${
                          autoPostTargets.includes("instagram") && connection.instagramAccountId
                            ? "bg-pink-600 text-white border-pink-600"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Instagram Carousel
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="default-social-hashtags"
                      className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
                    >
                      Default Hashtags
                    </label>
                    <input
                      id="default-social-hashtags"
                      type="text"
                      value={defaultHashtags}
                      onChange={(e) => setDefaultHashtags(e.target.value)}
                      placeholder="#UsedCarsAustralia #DriveAway #CarSales"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={disconnecting}
                    onClick={() => void handleDisconnect()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-bold transition disabled:opacity-50"
                  >
                    {disconnecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Unlink className="w-3.5 h-3.5" />
                    )}
                    <span>Disconnect Meta Account</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {settingsSavedMsg && (
                      <span className="text-[11px] font-bold text-emerald-600">
                        {settingsSavedMsg}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => void handleSaveAutoPostSettings()}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-[11px] font-extrabold transition disabled:opacity-50"
                    >
                      {savingSettings && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>Save Auto-Post Settings</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">
                  1. One-Click Multi-Photo Posts
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Publish up to 10 R2 vehicle photos directly to Facebook Feed &amp; Instagram
                  Carousels with Drive-Away pricing.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">
                  2. Auto-Post New Arrivals
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Turn on Auto-Post so every new car published in Inventory lands on your Page
                  automatically.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">
                  3. Dealership-Isolated Tokens
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Each dealership connects its own Page securely using AES-256-GCM encrypted Page
                  Access Tokens.
                </p>
              </div>
            </div>

            {/* SaaS Owner Meta App Setup Checklist (auto-expanded if env vars not configured yet) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSetupGuide((prev) => !prev)}
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-blue-500" />
                  <span>
                    {metaAppConfigured
                      ? "Dealer Requirements (Facebook Page + Instagram Business)"
                      : "Platform Setup Needed: Add META_APP_ID & META_APP_SECRET (2-Min Guide)"}
                  </span>
                </span>
                {showSetupGuide ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {showSetupGuide && (
                <div className="p-4 space-y-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {!metaAppConfigured && (
                    <>
                      <p>
                        <strong>For SaaS Owner (One-Time Setup on developers.facebook.com):</strong>
                      </p>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>
                          Create a Meta App (Business type) and add{" "}
                          <strong>Facebook Login for Business</strong> +{" "}
                          <strong>Instagram Graph API</strong>.
                        </li>
                        <li>
                          Add this exact <strong>Valid OAuth Redirect URI</strong>:
                          <div className="mt-1 flex items-center gap-2">
                            <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[10.5px] truncate">
                              {callbackUrl}
                            </code>
                            <button
                              type="button"
                              onClick={() => void handleCopy(callbackUrl, "callback")}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                            >
                              {copiedCallback ? "Copied!" : "Copy URI"}
                            </button>
                          </div>
                        </li>
                        <li>
                          Set <code className="font-mono">META_APP_ID</code> and{" "}
                          <code className="font-mono">META_APP_SECRET</code> (plus optional{" "}
                          <code className="font-mono">SOCIAL_TOKEN_ENCRYPTION_KEY</code>) in Vercel
                          Environment Variables and redeploy.
                        </li>
                      </ol>
                    </>
                  )}
                  <p className="pt-1 text-slate-500">
                    <strong>For Dealers:</strong> To publish to Instagram as well as Facebook,
                    switch your Instagram account to <strong>Professional (Business/Creator)</strong>{" "}
                    and link it to your dealership&apos;s Facebook Page in Meta Business Suite before
                    connecting.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Phase 2: Facebook & Instagram Lead Ads -> Instant CRM Sync */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                <Inbox className="w-3 h-3" />
                <span>Phase 2 • Instant CRM Leads</span>
              </span>
              {connection?.leadAdsEnabled && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                  <span>Live Webhook Active</span>
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Facebook &amp; Instagram Lead Ads → Auto-Sync to CRM
            </h3>
            <p className="text-xs text-slate-500">
              Every time a buyer submits a Facebook or Instagram Lead Ad form, Carfire captures their
              contact details, matches the vehicle, runs your CRM assignment rules, and alerts your
              sales team in 2 seconds.
            </p>
          </div>

          {connection && canManageConnection && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={togglingLeadAds}
                onClick={() => void handleToggleLeadAds()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-xs transition disabled:opacity-50 ${
                  connection.leadAdsEnabled
                    ? "border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                {togglingLeadAds ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5" />
                )}
                <span>
                  {connection.leadAdsEnabled ? "Pause Lead Sync" : "Enable Live Lead Sync"}
                </span>
              </button>

              <button
                type="button"
                disabled={syncingLeadAds}
                onClick={() => void handleSyncMissedLeads()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition disabled:opacity-50"
              >
                {syncingLeadAds ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                )}
                <span>Sync Missed Leads</span>
              </button>
            </div>
          )}
        </div>

        <div className="p-5 space-y-4 text-xs">
          {!connection && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                Connect your Facebook Page above first (with Lead Ads access) to start receiving
                Facebook &amp; Instagram Ad leads automatically in your CRM.
              </span>
              {canManageConnection && (
                <a
                  href="/api/admin/social/meta/connect?include_leads=1"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0 transition"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Connect with Lead Ads</span>
                </a>
              )}
            </div>
          )}

          {leadAdsMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{leadAdsMessage}</span>
            </div>
          )}

          {leadAdsError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 space-y-2">
              <div className="font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{leadAdsError}</span>
              </div>
              {leadAdsNeedsUpgrade && canManageConnection && (
                <a
                  href="/api/admin/social/meta/connect?include_leads=1"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reconnect &amp; Grant Lead Ads Permission (leads_retrieval)</span>
                </a>
              )}
            </div>
          )}

          {connection && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
              <div>
                <strong>Subscribed Page:</strong> {connection.facebookPageName} •{" "}
                <strong>Status:</strong>{" "}
                {connection.leadAdsEnabled ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    Listening for FB/IG Lead Ads
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-bold">
                    Not Subscribed Yet
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {connection.leadAdsLastReceivedAt && (
                  <span className="text-slate-400">
                    Last lead: {new Date(connection.leadAdsLastReceivedAt).toLocaleString("en-AU")}
                  </span>
                )}
                {canManageConnection && (
                  <a
                    href="/api/admin/social/meta/connect?include_leads=1"
                    className="text-blue-600 dark:text-blue-400 font-bold hover:underline"
                  >
                    Grant leads_retrieval →
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Recent Synced Meta Lead Ads */}
          {initialLeadAdEvents.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[11px] font-black text-slate-700 dark:text-slate-200">
                  Recent Facebook &amp; Instagram Lead Ads Captured
                </span>
                <span className="text-[10.5px] text-slate-400">
                  Latest {initialLeadAdEvents.length}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {initialLeadAdEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                            ev.platform === "instagram"
                              ? "bg-pink-500/10 text-pink-600 dark:text-pink-400"
                              : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                          }`}
                        >
                          {ev.platform} Ad
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${
                            ev.status === "ingested"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {ev.status === "ingested" ? "Synced to CRM" : "Failed"}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {ev.buyerName || "Meta Lead"}
                        </span>
                        {(ev.buyerPhone || ev.buyerEmail) && (
                          <span className="text-[11px] text-slate-500">
                            ({[ev.buyerPhone, ev.buyerEmail].filter(Boolean).join(" • ")})
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        {[ev.campaignName, ev.adName, ev.formName].filter(Boolean).join(" • ") ||
                          `Leadgen #${ev.leadgenId}`}{" "}
                        • {new Date(ev.createdAt).toLocaleString("en-AU")}
                      </div>
                      {ev.errorMessage && (
                        <div className="text-[10.5px] text-rose-600 dark:text-rose-400">
                          {ev.errorMessage}
                        </div>
                      )}
                    </div>

                    {ev.leadId && (
                      <Link
                        href={`/admin/leads/${ev.leadId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 transition shrink-0"
                      >
                        <span>Open Lead</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Meta Webhook One-Time Configuration Guide */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowWebhookGuide((prev) => !prev)}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200"
            >
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {metaWebhookVerifyConfigured
                    ? "Meta Lead Ads Webhook Endpoint Details (Configured)"
                    : "One-Time Webhook Setup: Connect Meta Page → leadgen to Carfire"}
                </span>
              </span>
              {showWebhookGuide ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {showWebhookGuide && (
              <div className="p-4 space-y-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    In Vercel Environment Variables, add{" "}
                    <code className="font-mono">META_WEBHOOK_VERIFY_TOKEN</code> (any secret phrase
                    you choose, e.g. <code className="font-mono">carfire_meta_leads_2026</code>) and
                    redeploy.
                  </li>
                  <li>
                    In Meta App Dashboard → <strong>Webhooks</strong> → select{" "}
                    <strong>Page</strong> object → paste this exact <strong>Callback URL</strong>:
                    <div className="mt-1 flex items-center gap-2">
                      <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[10.5px] truncate">
                        {webhookUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopy(webhookUrl, "webhook")}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                      >
                        {copiedWebhook ? "Copied!" : "Copy URL"}
                      </button>
                    </div>
                  </li>
                  <li>
                    Enter your <code className="font-mono">META_WEBHOOK_VERIFY_TOKEN</code>, click{" "}
                    <strong>Verify and Save</strong>, and subscribe to the{" "}
                    <code className="font-mono">leadgen</code> field.
                  </li>
                  <li>
                    Add <code className="font-mono">leads_retrieval</code> in Meta App Permissions,
                    then click <strong>Enable Live Lead Sync</strong> above!
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Phase 3: Facebook Messenger & Instagram DMs -> Unified CRM Chat Hub */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-sky-500/10 text-sky-700 dark:text-sky-300">
                <MessagesSquare className="w-3 h-3" />
                <span>Phase 3 • Unified Social Inbox</span>
              </span>
              {connection?.messagingEnabled && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0084FF] text-white">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-200 animate-pulse" />
                  <span>Live DMs Active</span>
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Facebook Messenger &amp; Instagram DMs → Unified CRM Chat
            </h3>
            <p className="text-xs text-slate-500">
              Every Facebook Page message and Instagram DM lands directly in Carfire CRM so your
              sales team can reply live alongside Live Chat, Email, WhatsApp &amp; SMS.
            </p>
          </div>

          {connection && canManageConnection && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={togglingMessaging}
                onClick={() => void handleToggleMessaging()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-xs transition disabled:opacity-50 ${
                  connection.messagingEnabled
                    ? "border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    : "bg-gradient-to-r from-[#0084FF] to-pink-600 hover:opacity-95 text-white"
                }`}
              >
                {togglingMessaging ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <MessagesSquare className="w-3.5 h-3.5" />
                )}
                <span>
                  {connection.messagingEnabled ? "Pause DM Sync" : "Enable Live DM Sync"}
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="p-5 space-y-4 text-xs">
          {!connection && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                Connect your Facebook Page &amp; Instagram Business account above with messaging
                access to receive &amp; reply to DMs inside Carfire CRM.
              </span>
              {canManageConnection && (
                <a
                  href="/api/admin/social/meta/connect?include_leads=1&include_messaging=1"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#0084FF] to-pink-600 text-white text-[11px] font-bold shrink-0 transition"
                >
                  <MessagesSquare className="w-3.5 h-3.5" />
                  <span>Connect with DMs</span>
                </a>
              )}
            </div>
          )}

          {messagingMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{messagingMsg}</span>
            </div>
          )}

          {messagingError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 space-y-2">
              <div className="font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{messagingError}</span>
              </div>
              {messagingNeedsUpgrade && canManageConnection && (
                <a
                  href="/api/admin/social/meta/connect?include_leads=1&include_messaging=1"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reconnect &amp; Grant Messaging Permissions</span>
                </a>
              )}
            </div>
          )}

          {connection && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
              <div>
                <strong>Inbox Status:</strong>{" "}
                {connection.messagingEnabled ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    Listening for FB Messenger{connection.instagramAccountId ? " & IG DMs" : ""}
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-bold">
                    Not Subscribed Yet
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {connection.messagingLastReceivedAt && (
                  <span className="text-slate-400">
                    Last DM: {new Date(connection.messagingLastReceivedAt).toLocaleString("en-AU")}
                  </span>
                )}
                {canManageConnection && (
                  <a
                    href="/api/admin/social/meta/connect?include_leads=1&include_messaging=1"
                    className="text-sky-600 dark:text-sky-400 font-bold hover:underline"
                  >
                    Grant DM Permissions →
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Recent Social DM Conversations */}
          {initialConversations.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[11px] font-black text-slate-700 dark:text-slate-200">
                  Recent Messenger &amp; Instagram DM Threads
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
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                            conv.platform === "instagram"
                              ? "bg-pink-500/10 text-pink-600 dark:text-pink-400"
                              : "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                          }`}
                        >
                          {conv.platform === "instagram" && (
                            <Instagram className="w-2.5 h-2.5" />
                          )}
                          <span>{conv.platform === "instagram" ? "IG DM" : "Messenger"}</span>
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {conv.participantName ||
                            (conv.participantUsername ? `@${conv.participantUsername}` : "Buyer")}
                        </span>
                        {conv.participantUsername &&
                          conv.participantName !== `@${conv.participantUsername}` && (
                            <span className="text-[10.5px] text-slate-400">
                              @{conv.participantUsername}
                            </span>
                          )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {conv.lastMessagePreview || "Message thread active"} •{" "}
                        {new Date(conv.lastMessageAt).toLocaleString("en-AU")}
                      </div>
                    </div>

                    <Link
                      href={`/admin/leads/${conv.leadId}?tab=messages&channel=${conv.platform}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold hover:bg-sky-100 transition shrink-0"
                    >
                      <span>Reply in CRM</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Phase 3 Webhook Toggle Checklist */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMessagingGuide((prev) => !prev)}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200"
            >
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  Meta Dashboard Setup: Subscribe to Page &amp; Instagram Messages (Same Webhook URL)
                </span>
              </span>
              {showMessagingGuide ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {showMessagingGuide && (
              <div className="p-4 space-y-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    In Meta App → <strong>Permissions and features</strong>, add{" "}
                    <code className="font-mono">pages_messaging</code> and{" "}
                    <code className="font-mono">instagram_manage_messages</code>.
                  </li>
                  <li>
                    In <strong>Webhooks → Page</strong> (same URL{" "}
                    <code className="font-mono">{webhookUrl}</code>), subscribe to{" "}
                    <code className="font-mono">messages</code> and{" "}
                    <code className="font-mono">messaging_postbacks</code>.
                  </li>
                  <li>
                    In <strong>Webhooks → Instagram</strong> (same Callback URL &amp; Verify
                    Token), subscribe to <code className="font-mono">messages</code>.
                  </li>
                  <li>
                    Click <strong>Enable Live DM Sync</strong> above — every new Messenger or IG DM
                    opens automatically inside <strong>Leads &amp; CRM</strong> with live 2-way
                    replies!
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Official WhatsApp Business Cloud API (2-Way In-App Chat) */}
      <WhatsAppCloudCard
        initialConnection={initialWhatsAppConnection}
        initialConversations={initialWhatsAppConversations}
        webhookUrl={webhookUrl}
        canManageConnection={canManageConnection}
      />

      {/* Published Stock: 1-Click Publish to Facebook & Instagram + Free Marketplace Copy */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black">
              Publish Vehicles to Facebook, Instagram &amp; Marketplace
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Post live carousels directly to your connected Page &amp; Instagram, or copy formatted
              Marketplace listings in 1 click.
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {publishedVehicles.length} Published Vehicles
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {publishedVehicles.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Publish vehicles in Inventory to post them to Facebook, Instagram &amp; Marketplace.
            </div>
          ) : (
            publishedVehicles.map((v) => (
              <div
                key={v.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {v.year} {v.make} {v.model} {v.variant || ""}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Stock #{v.stock_number} • {formatAud(v.total_price_cents)} Drive Away
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {connection ? (
                    <button
                      type="button"
                      onClick={() => setComposerVehicle(v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-pink-600 hover:from-blue-700 hover:to-pink-700 text-white text-xs font-extrabold shadow-xs transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        Publish to FB{connection.instagramAccountId ? " / IG" : ""}
                      </span>
                    </button>
                  ) : (
                    <a
                      href="/api/admin/social/meta/connect"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 transition"
                    >
                      <Send className="w-3 h-3" />
                      <span>Connect to Post</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setFbMarketplaceVehicle(v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition"
                  >
                    <Share2 className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Marketplace Copy</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Recent Direct Social Publishing History */}
      {initialPostLogs.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="text-sm font-black">Recent Facebook &amp; Instagram Posts</h3>
            <span className="text-[11px] text-slate-400">Latest {initialPostLogs.length}</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {initialPostLogs.map((log) => (
              <div
                key={log.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        log.platform === "instagram"
                          ? "bg-pink-500/10 text-pink-600 dark:text-pink-400"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      }`}
                    >
                      {log.platform}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        log.status === "published"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {log.status === "published" ? "Published" : "Failed"}
                    </span>
                    {log.triggeredBy === "auto_publish" && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300">
                        Auto-Post
                      </span>
                    )}
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {log.vehicleTitle || "Vehicle Post"}
                    </span>
                  </div>
                  {log.errorMessage && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400">
                      {log.errorMessage}
                    </div>
                  )}
                  <div className="text-[10.5px] text-slate-400 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{new Date(log.createdAt).toLocaleString("en-AU")}</span>
                  </div>
                </div>

                {log.permalinkUrl && (
                  <a
                    href={log.permalinkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-bold shrink-0 transition"
                  >
                    <span>View Live</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Meta Catalog Feed & Meta Pixel Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Facebook AIA Catalog Feed */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-black">
                Facebook &amp; Instagram Dynamic Ads (AIA)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Paste this XML feed into Meta Commerce Manager to automatically advertise all{" "}
                {publishedVehicles.length} published vehicles across Facebook Marketplace, Feed
                &amp; Instagram.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
              Auto-Sync XML
            </span>
          </div>

          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] truncate">
            /api/feeds/facebook-aia.xml
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy(feedUrl, "feed")}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? "Copied Feed URL" : "Copy Catalog Feed URL"}</span>
            </button>
            <a
              href="/api/feeds/facebook-aia.xml"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <span>Preview XML</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Meta Pixel Retargeting */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <Megaphone className="w-4 h-4 text-pink-500" />
                <span>Meta Pixel Retargeting</span>
              </div>
              {metaPixelId ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Active: {metaPixelId}</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  Not Configured
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Automatically tracks vehicle views and buyer leads on your public storefront so you
              can retarget interested shoppers on Facebook &amp; Instagram.
            </p>
          </div>

          <Link
            href="/admin/settings"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{metaPixelId ? "Update Meta Pixel ID" : "Connect Meta Pixel ID"}</span>
          </Link>
        </div>
      </div>

      {/* Direct Meta FB/IG Post Composer Modal */}
      <SocialPostComposerModal
        vehicle={composerVehicle}
        connection={connection}
        dealershipName={dealershipName}
        primaryDomain={primaryDomain}
        dealershipSlug={dealershipSlug}
        onClose={() => setComposerVehicle(null)}
        onPublished={() => router.refresh()}
      />

      {/* Free FB Marketplace Copy/Download Modal */}
      <FbMarketplaceModal
        vehicle={fbMarketplaceVehicle}
        dealershipName={dealershipName}
        onClose={() => setFbMarketplaceVehicle(null)}
      />
    </div>
  );
}
