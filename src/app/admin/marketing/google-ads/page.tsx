import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { GoogleAdsHubClient } from "@/components/admin/GoogleAdsHubClient";

export const dynamic = "force-dynamic";

export default async function AdminGoogleAdsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles }, branding] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
  ]);

  const publishedCount = vehicles.filter((v) => v.publication_status === "published").length;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Google Ads &amp; Free Vehicle Listings</h1>
        <p className="text-sm text-slate-500 mt-1">
          Sync your live inventory to Google Merchant Center and connect your Google Analytics 4 / Google Ads conversion tag.
        </p>
      </div>

      <GoogleAdsHubClient
        publishedCount={publishedCount}
        gaMeasurementId={branding.gaMeasurementId || ""}
      />
    </div>
  );
}
