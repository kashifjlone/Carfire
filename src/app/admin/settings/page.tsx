import React from "react";
import Link from "next/link";
import { Download, Globe, FileText, QrCode, Smartphone, Palette } from "lucide-react";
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
          <h1 className="text-2xl font-black tracking-tight">Dealership Branding &amp; Identity</h1>
          <p className="text-sm text-slate-500 mt-1">
            Central brand hub — colours, logo, letterhead, and bank details automatically sync across your website, invoices, QR passports, and mobile app.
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

      {/* Connected Everywhere Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 mb-2.5">
          <Palette className="w-3.5 h-3.5 text-pink-500" />
          <span>Synced Everywhere Automatically</span>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href="/admin/pages"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-500/20 transition"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Website &amp; VDPs</span>
          </Link>
          <Link
            href="/admin/cash-flow"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-500/20 transition"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Tax Invoices &amp; Letterhead</span>
          </Link>
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-500/10 text-purple-700 dark:text-purple-300 font-semibold hover:bg-purple-500/20 transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Passports &amp; Window Cards</span>
          </Link>
          <Link
            href="/manifest.webmanifest"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-500/10 text-pink-700 dark:text-pink-300 font-semibold hover:bg-pink-500/20 transition"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>PWA Mobile App</span>
          </Link>
        </div>
      </div>

      <BrandingSettingsForm initialBranding={initialBranding} dealershipName={ctx.dealershipName} />
    </div>
  );
}
