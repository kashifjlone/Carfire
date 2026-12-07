import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { BrandingSettingsForm } from "@/components/admin/BrandingSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const initialBranding = await getStorefrontBrandingAction(ctx.dealershipId);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Storefront Branding &amp; Settings</h1>
        <p className="text-sm text-slate-500 mt-1">
          Customise your dealership&apos;s storefront colours, hero headline, logo, and opening hours.
        </p>
      </div>

      <BrandingSettingsForm initialBranding={initialBranding} dealershipName={ctx.dealershipName} />
    </div>
  );
}
