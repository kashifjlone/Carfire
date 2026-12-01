import React from "react";
import { PortalSyndicationHub } from "@/components/admin/PortalSyndicationHub";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";

export default function AdminSyndicationPage() {
  const publishedCount = SAMPLE_VEHICLES.filter((v) => v.publication_status === "published").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Portal Syndication &amp; Feeds</h1>
        <p className="text-sm text-slate-500 mt-1">
          Syndicate your live inventory to Facebook AIA, Carsales (TPLS), Gumtree/Autotrader, and Drive.com.au.
        </p>
      </div>

      <PortalSyndicationHub publishedCount={publishedCount} />
    </div>
  );
}
