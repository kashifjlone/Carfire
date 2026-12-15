import React from "react";
import Link from "next/link";
import { Phone, Car } from "lucide-react";

interface StorefrontHeaderProps {
  dealershipName: string;
  phone: string;
  licenceNumber?: string;
  state?: string;
  primaryColor?: string;
  accentColor?: string;
  logoUrl?: string;
  showLocationsLink?: boolean;
}

export function StorefrontHeader({
  dealershipName,
  phone,
  licenceNumber,
  state = "NSW",
  primaryColor = "#2563eb",
  accentColor = "#0f172a",
  logoUrl,
  showLocationsLink = false,
}: StorefrontHeaderProps) {
  return (
    <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-50">
      {/* Statutory Dealer Licence Banner (Mandatory under State Motor Car Traders Laws) */}
      <div
        className="text-slate-200 text-xs py-1.5 px-4 text-center border-b border-slate-800"
        style={{ backgroundColor: accentColor }}
      >
        <span>Licensed Motor Dealer: </span>
        <strong className="text-white">
          {state === "VIC" ? `LMCT ${licenceNumber || "TBD"}` : `${state} MD ${licenceNumber || "TBD"}`}
        </strong>
        <span className="mx-2">•</span>
        <span>ACL Single Drive-Away Price Guaranteed</span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
        <Link
          href="/storefront"
          className="flex items-center gap-2 font-bold text-xl shrink-0"
          style={{ color: primaryColor }}
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={dealershipName} className="h-8 w-auto object-contain rounded" />
          ) : (
            <Car className="w-6 h-6" />
          )}
          <span>{dealershipName}</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <Link href="/storefront" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
            Buy
          </Link>
          <Link href="/sell-your-car" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
            Sell Your Car
          </Link>
          {showLocationsLink && (
            <Link href="/locations" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
              Locations
            </Link>
          )}
          <Link href="/about" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
            About Us
          </Link>
          <Link href="/contact" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
            Contact Us
          </Link>
          <Link href="/blog" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
            Blog
          </Link>
        </nav>

        <div className="flex items-center gap-4 shrink-0">
          <a
            href={`tel:${phone}`}
            className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-600 transition"
          >
            <Phone className="w-4 h-4 text-blue-600" />
            <span>{phone}</span>
          </a>
        </div>
      </div>

      {/* Mobile Navigation */}
      <nav className="md:hidden border-t border-slate-100 dark:border-slate-800 px-4 py-2 flex items-center justify-center gap-5 text-xs font-semibold text-slate-600 dark:text-slate-300 overflow-x-auto">
        <Link href="/storefront" className="hover:text-blue-600 shrink-0">Buy</Link>
        <Link href="/sell-your-car" className="hover:text-blue-600 shrink-0">Sell Car</Link>
        {showLocationsLink && (
          <Link href="/locations" className="hover:text-blue-600 shrink-0">Locations</Link>
        )}
        <Link href="/about" className="hover:text-blue-600 shrink-0">About Us</Link>
        <Link href="/contact" className="hover:text-blue-600 shrink-0">Contact</Link>
        <Link href="/blog" className="hover:text-blue-600 shrink-0">Blog</Link>
      </nav>
    </header>
  );
}
