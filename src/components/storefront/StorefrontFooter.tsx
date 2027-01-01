import React from "react";
import Link from "next/link";
import { Clock, Phone, ShieldCheck } from "lucide-react";
import { PoweredByCarfire } from "@/components/marketing/PoweredByCarfire";
import { StorefrontLiveChatWidget } from "@/components/storefront/StorefrontLiveChatWidget";

interface StorefrontFooterProps {
  dealershipName: string;
  phone: string;
  licenceLabel: string;
  heroHeadline: string;
  heroSubheadline: string;
  openingHours: string;
  showLocationsLink?: boolean;
}

export function StorefrontFooter({
  dealershipName,
  phone,
  licenceLabel,
  heroHeadline,
  heroSubheadline,
  openingHours,
  showLocationsLink = false,
}: StorefrontFooterProps) {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-300 mt-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Dealership Promise & Headline */}
        <div className="md:col-span-2 space-y-3">
          <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
            {heroHeadline}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-2xl">
            {heroSubheadline}
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Hours: {openingHours}</span>
            </span>
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1.5 hover:text-white transition"
            >
              <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{phone}</span>
            </a>
          </div>
        </div>

        {/* Quick Links */}
        <div className="space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Explore {dealershipName}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <Link href="/storefront" className="hover:text-white transition">Buy Cars</Link>
            <Link href="/storefront?condition=new" className="hover:text-white transition">New Cars</Link>
            <Link href="/storefront?condition=used" className="hover:text-white transition">Used Cars</Link>
            <Link href="/sell-your-car" className="hover:text-white transition">Sell Your Car</Link>
            {showLocationsLink && (
              <Link href="/locations" className="hover:text-white transition">Our Yards</Link>
            )}
            <Link href="/about" className="hover:text-white transition">About Us</Link>
            <Link href="/contact" className="hover:text-white transition">Contact Us</Link>
            <Link href="/blog" className="hover:text-white transition">Blog</Link>
            <Link href="/privacy" className="hover:text-white transition col-span-2">
              Privacy Policy &amp; APP 8 Notice
            </Link>
            <Link href="/terms" className="hover:text-white transition">
              Terms of Service
            </Link>
            <Link href="/data-deletion" className="hover:text-white transition">
              Data Deletion
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800 py-5 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>{dealershipName} • {licenceLabel}</span>
          </span>
          <PoweredByCarfire />
        </div>
      </div>

      <StorefrontLiveChatWidget
        dealershipName={dealershipName}
        dealerPhone={phone}
      />
    </footer>
  );
}
