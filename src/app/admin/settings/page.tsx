import React from "react";
import { Download } from "lucide-react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { BrandingSettingsForm } from "@/components/admin/BrandingSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const initialBranding = await getStorefrontBrandingAction(ctx.dealershipId);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Storefront Branding &amp; Settings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Customise your dealership&apos;s storefront colours, hero headline, logo, invoice letterhead, and bank details.
          </p>
        </div>

        <a
          href="/api/admin/backup"
          download
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition shadow-sm self-start"
        >
          <Download className="w-4 h-4 text-blue-600" />
          <span>Download 1-Click Data Backup (JSON)</span>
        </a>
      </div>

      <BrandingSettingsForm initialBranding={initialBranding} dealershipName={ctx.dealershipName} />
    </div>
  );
}
