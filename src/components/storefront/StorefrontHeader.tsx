"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Phone, Car, ChevronDown } from "lucide-react";

interface StorefrontHeaderProps {
  dealershipName: string;
  phone: string;
  licenceNumber?: string;
  state?: string;
  primaryColor?: string;
  accentColor?: string;
  logoUrl?: string;
}

const BUY_MENU_ITEMS = [
  { href: "/storefront", label: "All Cars" },
  { href: "/storefront?condition=new", label: "New Cars" },
  { href: "/storefront?condition=used", label: "Used Cars" },
];

export function StorefrontHeader({
  dealershipName,
  phone,
  licenceNumber,
  state = "NSW",
  primaryColor = "#2563eb",
  accentColor = "#0f172a",
  logoUrl,
}: StorefrontHeaderProps) {
  const [buyOpen, setBuyOpen] = useState(false);
  const [mobileBuyOpen, setMobileBuyOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setBuyOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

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
          <div
            ref={dropdownRef}
            className="relative"
            onMouseEnter={() => setBuyOpen(true)}
            onMouseLeave={() => setBuyOpen(false)}
          >
            <button
              type="button"
              onClick={() => setBuyOpen((prev) => !prev)}
              aria-expanded={buyOpen}
              className="inline-flex items-center gap-1 py-1 hover:text-blue-600 dark:hover:text-blue-400 transition"
            >
              <span>Buy</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${buyOpen ? "rotate-180" : ""}`} />
            </button>

            {buyOpen && (
              <div className="absolute left-0 top-full pt-1.5 w-44 z-50">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1.5">
                  {BUY_MENU_ITEMS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setBuyOpen(false)}
                      className="block px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Link href="/sell-your-car" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
            Sell Your Car
          </Link>
          <Link href="/about" className="hover:text-blue-600 dark:hover:text-blue-400 transition">
            About Us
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
      <nav className="md:hidden border-t border-slate-100 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
        <div className="flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => setMobileBuyOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 hover:text-blue-600 shrink-0"
          >
            <span>Buy</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileBuyOpen ? "rotate-180" : ""}`} />
          </button>
          <Link href="/sell-your-car" className="hover:text-blue-600 shrink-0">Sell Car</Link>
          <Link href="/about" className="hover:text-blue-600 shrink-0">About Us</Link>
          <Link href="/blog" className="hover:text-blue-600 shrink-0">Blog</Link>
        </div>

        {mobileBuyOpen && (
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-4">
            {BUY_MENU_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileBuyOpen(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-blue-600 transition"
              >
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </nav>
    </header>
  );
}
