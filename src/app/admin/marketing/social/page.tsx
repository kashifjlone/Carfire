import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import {
  getRecentMetaLeadAdEvents,
  getRecentSocialConversations,
  getRecentSocialPostLogs,
  getSocialConnectionSummary,
} from "@/lib/social/service";
import {
  getRecentWhatsAppConversations,
  getWhatsAppConnectionSummary,
} from "@/lib/whatsapp/service";
import { getMetaAppCredentials } from "@/lib/social/meta-graph";
import { getPendingMetaPagesAction } from "@/lib/social/actions";
import { SocialMediaHubClient } from "@/components/admin/SocialMediaHubClient";

export const dynamic = "force-dynamic";

export default async function AdminSocialMediaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [ctx, resolvedParams] = await Promise.all([
    getAuthenticatedTenantContext(),
    searchParams,
  ]);

  const metaSocialAccess = await getMetaSocialSuiteAccess(ctx.dealershipId);

  const [
    { vehicles },
    branding,
    connection,
    postLogs,
    leadAdEvents,
    socialConversations,
    whatsappConnection,
    whatsappConversations,
    pendingPages,
  ] = metaSocialAccess.enabled
    ? await Promise.all([
        fetchTenantVehicles(ctx.dealershipId),
        getStorefrontBrandingAction(ctx.dealershipId),
        getSocialConnectionSummary(ctx.dealershipId),
        getRecentSocialPostLogs(ctx.dealershipId, 15),
        getRecentMetaLeadAdEvents(ctx.dealershipId, 15),
        getRecentSocialConversations(ctx.dealershipId, 15),
        getWhatsAppConnectionSummary(ctx.dealershipId),
        getRecentWhatsAppConversations(ctx.dealershipId, 15),
        resolvedParams.select_page === "1"
          ? getPendingMetaPagesAction()
          : Promise.resolve([]),
      ])
    : [
        { vehicles: [] },
        { metaPixelId: "" },
        null,
        [],
        [],
        [],
        null,
        [],
        [],
      ];

  const publishedVehicles = vehicles.filter(
    (v) => v.publication_status === "published"
  );
  const metaCreds = getMetaAppCredentials();
  const metaWebhookVerifyConfigured = Boolean(
    process.env.META_WEBHOOK_VERIFY_TOKEN?.trim()
  );
  const canManageConnection =
    !ctx.isSupportView && ["owner", "admin", "manager"].includes(ctx.role);

  const metaError =
    typeof resolvedParams.meta_error === "string"
      ? resolvedParams.meta_error
      : null;
  const metaConnected = resolvedParams.meta_connected === "1";
  const preselectedVehicleId =
    typeof resolvedParams.vehicle === "string" ? resolvedParams.vehicle : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">
          Social Media &amp; Meta Publishing
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Connect your dealership&apos;s Facebook Page &amp; Instagram Business account to
          auto-publish vehicles, share carousels in 1 click, and sync Meta Dynamic Ads.
        </p>
      </div>

      <SocialMediaHubClient
        publishedVehicles={publishedVehicles}
        dealershipName={ctx.dealershipName}
        dealershipSlug={ctx.dealershipSlug}
        primaryDomain={ctx.primaryDomain}
        metaPixelId={branding.metaPixelId || ""}
        initialConnection={connection}
        initialPostLogs={postLogs}
        initialLeadAdEvents={leadAdEvents}
        initialConversations={socialConversations}
        initialWhatsAppConnection={whatsappConnection}
        initialWhatsAppConversations={whatsappConversations}
        pendingPages={pendingPages}
        metaAppConfigured={metaCreds.configured}
        metaWebhookVerifyConfigured={metaWebhookVerifyConfigured}
        canManageConnection={canManageConnection}
        metaConnectedFlag={metaConnected}
        metaErrorCode={metaError}
        preselectedVehicleId={preselectedVehicleId}
        metaSocialAccess={metaSocialAccess}
      />
    </div>
  );
}
