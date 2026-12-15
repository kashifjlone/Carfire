import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { SocialMediaHubClient } from "@/components/admin/SocialMediaHubClient";

export const dynamic = "force-dynamic";

export default async function AdminSocialMediaPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles }, branding] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
  ]);

  const publishedVehicles = vehicles.filter((v) => v.publication_status === "published");

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Social Media &amp; Facebook Marketing</h1>
        <p className="text-sm text-slate-500 mt-1">
          Sync your inventory to Facebook &amp; Instagram Dynamic Ads, configure Meta Pixel retargeting, or post free listings to Marketplace.
        </p>
      </div>

      <SocialMediaHubClient
        publishedVehicles={publishedVehicles}
        dealershipName={ctx.dealershipName}
        metaPixelId={branding.metaPixelId || ""}
      />
    </div>
  );
}
