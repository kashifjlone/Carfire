import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileWarning,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  getMetaDataDeletionStatus,
  isValidConfirmationCode,
} from "@/lib/social/data-deletion";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "User Data Deletion Instructions & Status | Carfire Australia",
  description:
    "Instructions for disconnecting Facebook, Instagram, and WhatsApp integrations and checking Meta Data Deletion confirmation codes.",
};

interface DataDeletionPageProps {
  searchParams: Promise<{ code?: string }>;
}

export default async function DataDeletionPage({ searchParams }: DataDeletionPageProps) {
  const params = await searchParams;
  const rawCode = typeof params.code === "string" ? params.code.trim() : "";
  const validFormat = rawCode ? isValidConfirmationCode(rawCode) : false;
  const statusRecord = validFormat ? await getMetaDataDeletionStatus(rawCode) : null;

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

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm space-y-7">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-3">
              <ShieldCheck className="w-4 h-4" />
              <span>Meta Platform Compliance • Privacy Act 1988 (Cth)</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight">
              User Data Deletion &amp; Status
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Applies to Facebook Login, Facebook Pages, Instagram Business, Messenger,
              Lead Ads, and WhatsApp Business Cloud API integrations on Carfire.
            </p>
          </div>

          {/* Confirmation Code Lookup */}
          <section className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <Search className="w-4 h-4 text-blue-600 shrink-0" />
              <h2>Check Deletion Request Status</h2>
            </div>

            <form method="GET" action="/data-deletion" className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                name="code"
                defaultValue={rawCode}
                placeholder="Enter confirmation code (e.g. cfdel_...)"
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-5 py-2.5 text-sm font-bold hover:opacity-90 transition cursor-pointer"
              >
                Check Status
              </button>
            </form>

            {rawCode && !validFormat && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-800 dark:text-amber-300">
                <FileWarning className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  That confirmation code format is invalid. Meta Data Deletion callback codes
                  start with <code className="font-mono font-bold">cfdel_</code> followed by
                  16 hexadecimal characters.
                </p>
              </div>
            )}

            {validFormat && statusRecord && (
              <div
                className={`rounded-xl border p-4 space-y-2 text-xs ${
                  statusRecord.status === "completed"
                    ? "border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200"
                    : "border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  {statusRecord.status === "pending" ? (
                    <Clock className="w-4 h-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {statusRecord.status === "completed"
                      ? "Deletion Request Completed"
                      : statusRecord.status === "pending"
                      ? "Deletion Request In Progress"
                      : "Verified — No Active Meta Connection Found"}
                  </span>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px] opacity-90">
                  <div>
                    <dt className="font-semibold inline">Confirmation Code: </dt>
                    <dd className="font-mono inline">{statusRecord.confirmationCode}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold inline">Connections Revoked: </dt>
                    <dd className="inline">{statusRecord.connectionsDisconnected}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold inline">Requested At: </dt>
                    <dd className="inline">
                      {new Date(statusRecord.requestedAt).toUTCString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold inline">Completed At: </dt>
                    <dd className="inline">
                      {statusRecord.completedAt
                        ? new Date(statusRecord.completedAt).toUTCString()
                        : "Pending"}
                    </dd>
                  </div>
                </dl>
                <p className="text-[11px] pt-1 opacity-80">
                  For privacy protection, no names, emails, phone numbers, page names, or
                  dealership identifiers are ever displayed on this public status page.
                </p>
              </div>
            )}

            {validFormat && !statusRecord && (
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-xs text-slate-600 dark:text-slate-300">
                <FileWarning className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                <p>
                  No deletion record was found for confirmation code{" "}
                  <code className="font-mono font-bold">{rawCode}</code>. If you recently
                  removed Carfire from Facebook, please retry in a moment or contact our
                  support team with your code.
                </p>
              </div>
            )}
          </section>

          {/* How to Delete / Disconnect Data */}
          <section className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
              <h2>How to Remove Your Meta Data from Carfire</h2>
            </div>

            <ol className="list-decimal list-inside space-y-2.5 text-sm">
              <li>
                <strong>Option A — Disconnect inside Carfire CRM:</strong> Sign in as a
                dealership Owner, Admin, or Manager, navigate to{" "}
                <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                  /admin/marketing/social
                </code>
                , and click <strong>Disconnect</strong> on your connected Facebook /
                Instagram Page or WhatsApp Business Cloud API card. This immediately stops
                posting, Lead Ad ingestion, and message syncing.
              </li>
              <li>
                <strong>Option B — Remove from Facebook Settings:</strong> Open your Facebook
                account → <strong>Settings &amp; Privacy</strong> → <strong>Settings</strong>{" "}
                → <strong>Security and Login / Business Integrations</strong> → locate{" "}
                <strong>Carfire</strong> → click <strong>Remove</strong>. Meta immediately
                notifies our verified callback endpoint to revoke stored access tokens and
                disable connected webhooks.
              </li>
              <li>
                <strong>Option C — Request Manual Deletion:</strong> Email our privacy team
                via the contact page on{" "}
                <Link href="/contact" className="text-blue-600 dark:text-blue-400 underline">
                  carfire.co.uk/contact
                </Link>{" "}
                or write to{" "}
                <a
                  href="mailto:privacy@carfire.co.uk"
                  className="text-blue-600 dark:text-blue-400 underline"
                >
                  privacy@carfire.co.uk
                </a>{" "}
                with the subject line <em>“Meta Data Deletion Request”</em>. Requests are
                processed within 7 business days (typically immediately via automated callback).
              </li>
            </ol>
          </section>

          <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              What Is Deleted vs. Legally Retained
            </h2>
            <p>
              When a Meta deletion or deauthorization request is processed, Carfire
              immediately revokes and wipes encrypted Meta OAuth access tokens, removes the
              stored Meta user identifier, and disables automated publishing, Lead Ad
              webhooks, and direct messaging sync for the linked connection.
            </p>
            <p>
              Completed vehicle sale contracts, ATO tax invoices, and statutory Motor
              Dealers Act dealings register entries held on behalf of an Australian licensed
              motor dealer may be retained strictly as required by Australian law (typically
              5–7 years).
            </p>
          </section>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500">
            <Link href="/privacy" className="hover:text-slate-900 dark:hover:text-white underline">
              Privacy Policy &amp; APP 8 Notice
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
