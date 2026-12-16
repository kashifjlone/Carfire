import React from "react";
import { PortalSyndicationHub } from "@/components/admin/PortalSyndicationHub";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

export default async function AdminSyndicationPage() {
  const ctx = await getAuthenticatedTenantContext();
  const { vehicles } = await fetchTenantVehicles(ctx.dealershipId);
  const publishedCount = vehicles.filter((v) => v.publication_status === "published").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Car Portals Syndication</h1>
        <p className="text-sm text-slate-500 mt-1">
          Syndicate your live inventory to Carsales (TPLS), Gumtree/Autotrader, and Drive.com.au. (Facebook &amp; Google feeds are under Social Media and Google Ads.)
        </p>
      </div>

      <PortalSyndicationHub publishedCount={publishedCount} />
    </div>
  );
}
