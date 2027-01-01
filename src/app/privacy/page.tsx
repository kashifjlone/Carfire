import React from "react";
import Link from "next/link";
import { ShieldCheck, Globe, Lock, ArrowLeft } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-bold mb-3">
              <ShieldCheck className="w-4 h-4" />
              <span>Privacy Act 1988 (Cth) • Australian Privacy Principles</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight">Privacy Policy &amp; APP 8 Disclosure</h1>
            <p className="text-xs text-slate-500 mt-1">
              Last Updated: December 2026 • Carfire Australia
            </p>
          </div>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              1. Australian Privacy Principles (APPs) by Design
            </h2>
            <p>
              Carfire Australia implements the Australian Privacy Principles under the{" "}
              <em>Privacy Act 1988 (Cth)</em> by design across all dealership storefronts, lead forms,
              finance repayment calculators, and trade-in appraisal workflows.
            </p>
          </section>

          <section className="p-5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-2 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            <div className="flex items-center gap-2 font-bold text-blue-800 dark:text-blue-300">
              <Globe className="w-4 h-4 shrink-0" />
              <h2>2. Overseas Disclosure Notice (APP 8)</h2>
            </div>
            <p>
              Customer contact details, vehicle enquiries, and trade-in appraisal records submitted
              through this platform are stored on enterprise cloud infrastructure located in{" "}
              <strong>Sydney, Australia (AWS / Supabase ap-southeast-2)</strong>.
            </p>
            <p>
              In accordance with Australian Privacy Principle 8 (APP 8), you are notified that
              authorised software engineering and technical support personnel located in{" "}
              <strong>Pakistan</strong> may access system logs or support records strictly for
              platform maintenance, security monitoring, and dealership support under strict
              role-based access controls and confidentiality obligations.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
              <h2>3. Trade-In Photos, Security &amp; Spam Act Opt-Out</h2>
            </div>
            <p>
              Trade-in vehicle photographs uploaded by prospective buyers are stored in private,
              non-public object storage prefixes to protect number plates and personal details.
              Commercial SMS and email communications comply with the{" "}
              <em>Spam Act 2003 (Cth)</em> and honour immediate <strong>STOP</strong> / unsubscribe requests.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              4. Meta (Facebook, Instagram &amp; WhatsApp) Data Deletion
            </h2>
            <p>
              Dealerships connecting Facebook Pages, Instagram Business accounts, Lead Ads,
              Messenger, or WhatsApp Business Cloud API store encrypted OAuth credentials strictly
              scoped to their own tenant. You can disconnect anytime in your CRM or remove Carfire
              from Facebook Business Integrations — our verified callback immediately revokes
              tokens and provides a status tracking code on our{" "}
              <Link href="/data-deletion" className="text-blue-600 dark:text-blue-400 underline font-semibold">
                User Data Deletion page
              </Link>
              .
            </p>
          </section>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500">
            <Link href="/data-deletion" className="hover:text-slate-900 dark:hover:text-white underline">
              User Data Deletion &amp; Status
            </Link>
            <Link href="/terms" className="hover:text-slate-900 dark:hover:text-white underline">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
