"use client";

import React, { useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface CategoryCard {
  id: string;
  label: string;
  paramKey: "body" | "fuel";
  paramValue: string;
  silhouette: React.ReactNode;
}

const CATEGORIES: CategoryCard[] = [
  {
    id: "suv",
    label: "SUVs",
    paramKey: "body",
    paramValue: "suv",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-slate-700 dark:text-slate-200" fill="none">
        <path
          d="M16 48 L18 33 L38 30 L56 16 L132 16 L154 31 L164 35 L164 48 Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M58 20 L127 20 L144 31 L46 31 Z" fill="currentColor" fillOpacity="0.22" />
        <circle cx="46" cy="49" r="10.5" fill="currentColor" />
        <circle cx="46" cy="49" r="5" fill="white" className="dark:fill-slate-900" />
        <circle cx="136" cy="49" r="10.5" fill="currentColor" />
        <circle cx="136" cy="49" r="5" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
  {
    id: "ute",
    label: "Utes",
    paramKey: "body",
    paramValue: "ute",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-slate-700 dark:text-slate-200" fill="none">
        <path
          d="M14 48 L16 33 L40 30 L56 17 L98 17 L102 31 L164 31 L164 48 Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M58 21 L94 21 L97 31 L46 31 Z" fill="currentColor" fillOpacity="0.22" />
        <circle cx="45" cy="49" r="10.5" fill="currentColor" />
        <circle cx="45" cy="49" r="5" fill="white" className="dark:fill-slate-900" />
        <circle cx="136" cy="49" r="10.5" fill="currentColor" />
        <circle cx="136" cy="49" r="5" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
  {
    id: "sedan",
    label: "Sedans",
    paramKey: "body",
    paramValue: "sedan",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-slate-700 dark:text-slate-200" fill="none">
        <path
          d="M15 48 L18 35 L46 32 L68 18 L120 18 L142 32 L164 35 L164 48 Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M70 22 L116 22 L134 32 L54 32 Z" fill="currentColor" fillOpacity="0.22" />
        <circle cx="46" cy="49" r="10" fill="currentColor" />
        <circle cx="46" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
        <circle cx="135" cy="49" r="10" fill="currentColor" />
        <circle cx="135" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
  {
    id: "hatch",
    label: "Hatchbacks",
    paramKey: "body",
    paramValue: "hatch",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-slate-700 dark:text-slate-200" fill="none">
        <path
          d="M22 48 L24 34 L46 31 L66 17 L128 17 L150 32 L154 48 Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M68 21 L123 21 L140 32 L53 32 Z" fill="currentColor" fillOpacity="0.22" />
        <circle cx="50" cy="49" r="10" fill="currentColor" />
        <circle cx="50" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
        <circle cx="130" cy="49" r="10" fill="currentColor" />
        <circle cx="130" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
  {
    id: "hybrid",
    label: "Hybrids",
    paramKey: "fuel",
    paramValue: "hybrid",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-emerald-700 dark:text-emerald-300" fill="none">
        <path
          d="M18 48 L20 34 L42 31 L62 17 L128 17 L150 31 L162 35 L162 48 Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M64 21 L123 21 L140 31 L50 31 Z" fill="currentColor" fillOpacity="0.24" />
        <path d="M92 24 L86 35 H93 L89 43 L99 31 H92 Z" fill="currentColor" />
        <circle cx="48" cy="49" r="10" fill="currentColor" />
        <circle cx="48" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
        <circle cx="134" cy="49" r="10" fill="currentColor" />
        <circle cx="134" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
  {
    id: "electric",
    label: "Electrics",
    paramKey: "fuel",
    paramValue: "electric",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-sky-600 dark:text-sky-400" fill="none">
        <path
          d="M16 48 L20 33 L48 29 L70 17 L126 17 L150 31 L164 36 L164 48 Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M72 21 L122 21 L140 31 L56 31 Z" fill="currentColor" fillOpacity="0.24" />
        <circle cx="47" cy="49" r="10" fill="currentColor" />
        <circle cx="47" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
        <circle cx="135" cy="49" r="10" fill="currentColor" />
        <circle cx="135" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
  {
    id: "wagon",
    label: "Wagons",
    paramKey: "body",
    paramValue: "wagon",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-slate-700 dark:text-slate-200" fill="none">
        <path
          d="M15 48 L18 35 L44 32 L66 18 L142 18 L156 33 L162 48 Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M68 22 L138 22 L148 33 L52 33 Z" fill="currentColor" fillOpacity="0.22" />
        <circle cx="46" cy="49" r="10" fill="currentColor" />
        <circle cx="46" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
        <circle cx="135" cy="49" r="10" fill="currentColor" />
        <circle cx="135" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
  {
    id: "van",
    label: "Vans",
    paramKey: "body",
    paramValue: "van",
    silhouette: (
      <svg viewBox="0 0 180 72" className="w-full h-14 text-slate-700 dark:text-slate-200" fill="none">
        <path
          d="M20 48 L22 30 L42 16 L150 16 L158 32 L158 48 Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M44 20 L74 20 L74 32 L30 32 Z" fill="currentColor" fillOpacity="0.22" />
        <circle cx="48" cy="49" r="10" fill="currentColor" />
        <circle cx="48" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
        <circle cx="132" cy="49" r="10" fill="currentColor" />
        <circle cx="132" cy="49" r="4.8" fill="white" className="dark:fill-slate-900" />
      </svg>
    ),
  },
];

export function BodyTypeCarousel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scrollRef = useRef<HTMLDivElement>(null);

  const activeBody = searchParams.get("body") || "";
  const activeFuel = searchParams.get("fuel") || "";

  const handleSelect = (cat: CategoryCard) => {
    const params = new URLSearchParams(searchParams.toString());
    const isCurrentlyActive =
      (cat.paramKey === "body" && activeBody === cat.paramValue) ||
      (cat.paramKey === "fuel" && activeFuel === cat.paramValue);

    params.delete("body");
    params.delete("fuel");

    if (!isCurrentlyActive) {
      params.set(cat.paramKey, cat.paramValue);
    }

    params.set("page", "1");
    router.push(`/storefront?${params.toString()}#catalog`);
  };

  const scrollBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
      <div className="relative group">
        <button
          type="button"
          onClick={() => scrollBy(-260)}
          aria-label="Scroll categories left"
          className="hidden sm:flex absolute left-0 top-1/2 -translate-y-1/2 -translate-x-3 z-10 w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition opacity-0 group-hover:opacity-100"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          ref={scrollRef}
          className="flex items-stretch gap-3.5 overflow-x-auto pb-2 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {CATEGORIES.map((cat) => {
            const isActive =
              (cat.paramKey === "body" && activeBody === cat.paramValue) ||
              (cat.paramKey === "fuel" && activeFuel === cat.paramValue);

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelect(cat)}
                className={`shrink-0 w-40 sm:w-44 rounded-2xl p-4 text-left transition border ${
                  isActive
                    ? "bg-blue-50 dark:bg-blue-950/40 border-blue-500 ring-2 ring-blue-500/20"
                    : "bg-slate-100/90 dark:bg-slate-900 border-slate-200/70 dark:border-slate-800 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                }`}
              >
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-2">
                  {cat.label}
                </div>
                {cat.silhouette}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollBy(260)}
          aria-label="Scroll categories right"
          className="hidden sm:flex absolute right-0 top-1/2 -translate-y-1/2 translate-x-3 z-10 w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
