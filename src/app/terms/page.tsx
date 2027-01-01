import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Terms of Service | Carfire Australia",
  description:
    "Terms of Service governing Carfire multi-tenant dealership software, storefronts, CRM, and Meta/WhatsApp integrations.",
};

export default function TermsOfServicePage() {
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
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold mb-3">
              <FileText className="w-4 h-4" />
              <span>Carfire Australia • Multi-Tenant Dealership SaaS</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight">Terms of Service</h1>
            <p className="text-xs text-slate-500 mt-1">
              Last Updated: January 2027 • Carfire Australia
            </p>
          </div>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              1. Service Overview
            </h2>
            <p>
              Carfire provides cloud-based inventory management, public vehicle storefronts,
              CRM lead management, compliance document generation, and optional third-party
              social/messaging integrations for licensed Australian motor dealerships.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              2. Dealership Pricing &amp; Statutory Compliance
            </h2>
            <p>
              Subscribing dealerships remain responsible for the accuracy of their vehicle
              descriptions, statutory motor dealer licensing details, and single-figure
              drive-away pricing obligations under section 48 of the{" "}
              <em>Australian Consumer Law (ACL)</em>. Any repayment or changeover figures
              displayed on storefronts are indicative estimates only.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              3. Meta, Instagram &amp; WhatsApp Integrations
            </h2>
            <p>
              Dealerships that voluntarily connect a Facebook Page, Instagram Business
              account, or WhatsApp Business Cloud API number authorise Carfire to publish
              selected inventory listings, ingest Lead Ad enquiries, and deliver two-way
              customer messages strictly on their behalf. Dealerships must comply with Meta
              Platform Terms, WhatsApp Business Messaging Policy (including the 24-hour
              customer service window and opt-in rules), and the{" "}
              <em>Spam Act 2003 (Cth)</em>. You may disconnect or request data deletion at any
              time via our{" "}
              <Link
                href="/data-deletion"
                className="text-blue-600 dark:text-blue-400 underline"
              >
                Data Deletion page
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              4. Acceptable Use &amp; Account Security
            </h2>
            <p>
              Users must safeguard login credentials, refrain from attempting to access other
              dealership tenants&apos; data, and must not upload unlawful, misleading, or
              infringing vehicle media. Carfire may suspend accounts that breach these terms
              or applicable Australian laws.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              5. Governing Law &amp; Contact
            </h2>
            <p>
              These Terms are governed by the laws of Australia. Questions regarding these
              Terms, billing, or privacy may be directed to{" "}
              <a
                href="mailto:privacy@carfire.co.uk"
                className="text-blue-600 dark:text-blue-400 underline"
              >
                privacy@carfire.co.uk
              </a>{" "}
              or through{" "}
              <Link href="/contact" className="text-blue-600 dark:text-blue-400 underline">
                carfire.co.uk/contact
              </Link>
              .
            </p>
          </section>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>ACL &amp; Privacy Act Ready</span>
            </span>
            <Link href="/privacy" className="hover:text-slate-900 dark:hover:text-white underline">
              Privacy Policy &amp; APP 8 Notice
            </Link>
            <Link
              href="/data-deletion"
              className="hover:text-slate-900 dark:hover:text-white underline"
            >
              User Data Deletion
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
