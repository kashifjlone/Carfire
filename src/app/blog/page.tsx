import React from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { BookOpen, Clock, ArrowRight } from "lucide-react";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";
import {
  fetchPublicStorefrontContext,
  getDealershipBlogArticles,
} from "@/lib/website/tenant-public";

export const dynamic = "force-dynamic";

export default async function BlogIndexPage() {
  const headerStore = await headers();
  const host = headerStore.get("x-tenant-host") || headerStore.get("host") || "localhost";
  const { config, branding, branches } = await fetchPublicStorefrontContext(host);
  const licence = config.licences?.[0];
  const articles = getDealershipBlogArticles(config.name);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <StorefrontHeader
        dealershipName={config.name}
        phone={config.phone}
        licenceNumber={branding.dealerLicenceNumber || licence?.number}
        state={licence?.jurisdiction || "NSW"}
        primaryColor={branding.primaryColor}
        accentColor={branding.accentColor}
        logoUrl={branding.logoUrl}
        showLocationsLink={branches.length > 1}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{config.name} Blog</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
              Car Buying Guides &amp; Dealership News
            </h1>
            <p className="text-sm text-slate-500 max-w-2xl">
              Practical Australian car-buying advice, PPSR checklists, and tips from the{" "}
              {config.name} team.
            </p>
          </div>

          <Link
            href="/storefront"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition self-start"
          >
            <span>Browse Live Stock</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {articles.map((article) => (
            <Link
              key={article.slug}
              href={`/blog/${article.slug}`}
              className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm hover:shadow-md hover:border-blue-500/40 transition flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300">
                    {article.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{article.readTime}</span>
                  </span>
                </div>

                <h2 className="text-lg font-black tracking-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                  {article.title}
                </h2>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {article.excerpt}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-blue-600 dark:text-blue-400">
                <span>{article.publishedAt}</span>
                <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
                  <span>Read Article</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </main>

      <PoweredByCarfire />
    </div>
  );
}
