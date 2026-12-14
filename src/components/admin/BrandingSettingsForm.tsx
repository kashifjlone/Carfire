"use client";

import React, { useState } from "react";
import { Palette, Clock, CheckCircle2, AlertCircle, Loader2, Sparkles, Landmark, FileText, Megaphone } from "lucide-react";
import type { StorefrontBranding } from "@/lib/branding/schema";
import { updateStorefrontBrandingAction } from "@/lib/branding/actions";

export function BrandingSettingsForm({
  initialBranding,
  dealershipName,
}: {
  initialBranding: StorefrontBranding;
  dealershipName: string;
}) {
  const [form, setForm] = useState<StorefrontBranding>(initialBranding);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setSaving(true);
    const res = await updateStorefrontBrandingAction(form);
    setSaving(false);

    if (!res.success) {
      setStatus({ type: "err", text: res.error || "Failed to save branding settings." });
      return;
    }

    setStatus({
      type: "ok",
      text: "Storefront branding saved! Live website (/storefront) updated.",
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <form
        onSubmit={handleSave}
        className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5 shadow-sm"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Palette className="w-4 h-4 text-blue-600" />
          <span>Storefront Theme &amp; Identity (Bounded Safe Settings)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Primary Brand Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.primaryColor}
                onChange={(e) => setForm((f) => ({ ...f, primaryColor: e.target.value }))}
                className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              />
              <input
                type="text"
                value={form.primaryColor}
                onChange={(e) => setForm((f) => ({ ...f, primaryColor: e.target.value }))}
                className="flex-1 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Header / Accent Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.accentColor}
                onChange={(e) => setForm((f) => ({ ...f, accentColor: e.target.value }))}
                className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              />
              <input
                type="text"
                value={form.accentColor}
                onChange={(e) => setForm((f) => ({ ...f, accentColor: e.target.value }))}
                className="flex-1 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Logo Image URL (Optional HTTPS or /path)</label>
          <input
            type="text"
            placeholder="https://pub-....r2.dev/dealerships/.../logo.png"
            value={form.logoUrl || ""}
            onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Storefront Hero Headline</label>
          <input
            type="text"
            required
            maxLength={100}
            value={form.heroHeadline}
            onChange={(e) => setForm((f) => ({ ...f, heroHeadline: e.target.value }))}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Hero Subheadline</label>
          <textarea
            rows={2}
            required
            maxLength={220}
            value={form.heroSubheadline}
            onChange={(e) => setForm((f) => ({ ...f, heroSubheadline: e.target.value }))}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Opening Hours</span>
            </span>
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={form.openingHours}
            onChange={(e) => setForm((f) => ({ ...f, openingHours: e.target.value }))}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">About Dealership (Footer Summary)</label>
          <textarea
            rows={2}
            maxLength={400}
            value={form.aboutText || ""}
            onChange={(e) => setForm((f) => ({ ...f, aboutText: e.target.value }))}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        {/* Invoice Letterhead & Legal Details */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <FileText className="w-4 h-4 text-blue-600" />
            <span>Tax Invoice Letterhead &amp; Dealer Legal Identity</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Legal Entity Name</label>
              <input
                type="text"
                maxLength={140}
                placeholder={dealershipName}
                value={form.legalEntityName || ""}
                onChange={(e) => setForm((f) => ({ ...f, legalEntityName: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ABN</label>
              <input
                type="text"
                maxLength={30}
                placeholder="12 345 678 901"
                value={form.abn || ""}
                onChange={(e) => setForm((f) => ({ ...f, abn: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Dealer Licence #</label>
              <input
                type="text"
                maxLength={50}
                placeholder="MD #089123"
                value={form.dealerLicenceNumber || ""}
                onChange={(e) => setForm((f) => ({ ...f, dealerLicenceNumber: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Invoice / Card Header Banner URL (Optional)</label>
              <input
                type="text"
                maxLength={300}
                placeholder="https://pub-....r2.dev/dealerships/.../header.png"
                value={form.invoiceHeaderUrl || ""}
                onChange={(e) => setForm((f) => ({ ...f, invoiceHeaderUrl: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Invoice Footer Note (Optional)</label>
              <input
                type="text"
                maxLength={300}
                placeholder="Thank you for your business. Balance due prior to delivery."
                value={form.invoiceFooterNote || ""}
                onChange={(e) => setForm((f) => ({ ...f, invoiceFooterNote: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Print Watermark Text (Optional)</label>
              <input
                type="text"
                maxLength={40}
                placeholder="e.g. CERTIFIED / DEMO"
                value={form.watermarkText || ""}
                onChange={(e) => setForm((f) => ({ ...f, watermarkText: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        {/* Australian Bank EFT Details */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Landmark className="w-4 h-4 text-emerald-600" />
            <span>Bank Account Details for Tax Invoices (EFT / PayID)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Bank Name</label>
              <input
                type="text"
                maxLength={80}
                placeholder="Commonwealth Bank"
                value={form.bankName || ""}
                onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Account Name</label>
              <input
                type="text"
                maxLength={100}
                placeholder={form.legalEntityName || dealershipName}
                value={form.bankAccountName || ""}
                onChange={(e) => setForm((f) => ({ ...f, bankAccountName: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">BSB (6 digits)</label>
              <input
                type="text"
                maxLength={7}
                placeholder="062-000"
                value={form.bankBsb || ""}
                onChange={(e) => setForm((f) => ({ ...f, bankBsb: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Account Number</label>
              <input
                type="text"
                maxLength={14}
                placeholder="10293847"
                value={form.bankAccountNumber || ""}
                onChange={(e) => setForm((f) => ({ ...f, bankAccountNumber: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">PayID (Optional)</label>
              <input
                type="text"
                maxLength={100}
                placeholder="accounts@dealer.com.au"
                value={form.payId || ""}
                onChange={(e) => setForm((f) => ({ ...f, payId: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        {/* Marketing & Retargeting Pixels */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Megaphone className="w-4 h-4 text-blue-600" />
            <span>Marketing &amp; Retargeting Pixels (Facebook / Google)</span>
          </div>
          <p className="text-[11px] text-slate-500">
            Add your own Meta Pixel ID to run Facebook &amp; Instagram dynamic retargeting ads on your dealership&apos;s storefront and vehicle pages.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Meta (Facebook) Pixel ID</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={20}
                placeholder="e.g. 123456789012345"
                value={form.metaPixelId || ""}
                onChange={(e) => setForm((f) => ({ ...f, metaPixelId: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Google Analytics 4 ID (Optional)</label>
              <input
                type="text"
                maxLength={25}
                placeholder="e.g. G-XXXXXXXXXX"
                value={form.gaMeasurementId || ""}
                onChange={(e) => setForm((f) => ({ ...f, gaMeasurementId: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        {status && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              status.type === "err"
                ? "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
                : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {status.type === "err" ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{status.text}</span>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2 transition shadow-sm"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Save &amp; Publish Branding</span>
          </button>
        </div>
      </form>

      {/* Live Preview Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm self-start">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Sparkles className="w-3.5 h-3.5 text-blue-500" />
          <span>Live Storefront Preview</span>
        </div>

        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
          <div
            className="px-4 py-3 text-white text-xs font-bold flex items-center justify-between"
            style={{ backgroundColor: form.accentColor }}
          >
            <span className="truncate">{dealershipName}</span>
            <span
              className="px-2 py-0.5 rounded text-[10px]"
              style={{ backgroundColor: form.primaryColor }}
            >
              Drive-Away
            </span>
          </div>
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 space-y-2">
            <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
              {form.heroHeadline}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{form.heroSubheadline}</p>
            <div className="pt-2 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
              Hours: {form.openingHours}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
