"use client";

import React, { useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface CategoryCard {
  id: string;
  label: string;
  paramKey: "body" | "fuel";
  paramValue: string;
  imageSrc: string;
}

const CATEGORIES: CategoryCard[] = [
  { id: "suv", label: "SUVs", paramKey: "body", paramValue: "suv", imageSrc: "/images/categories/suv.jpg" },
  { id: "ute", label: "Utes", paramKey: "body", paramValue: "ute", imageSrc: "/images/categories/ute.jpg" },
  { id: "sedan", label: "Sedans", paramKey: "body", paramValue: "sedan", imageSrc: "/images/categories/sedan.jpg" },
  { id: "hatch", label: "Hatchbacks", paramKey: "body", paramValue: "hatch", imageSrc: "/images/categories/hatch.jpg" },
  { id: "hybrid", label: "Hybrids", paramKey: "fuel", paramValue: "hybrid", imageSrc: "/images/categories/hybrid.jpg" },
  { id: "electric", label: "Electrics", paramKey: "fuel", paramValue: "electric", imageSrc: "/images/categories/electric.jpg" },
  { id: "wagon", label: "Wagons", paramKey: "body", paramValue: "wagon", imageSrc: "/images/categories/wagon.jpg" },
  { id: "van", label: "Vans", paramKey: "body", paramValue: "van", imageSrc: "/images/categories/van.jpg" },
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
    <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <div className="relative group">
        <button
          type="button"
          onClick={() => scrollBy(-260)}
          aria-label="Scroll categories left"
          className="hidden sm:flex absolute left-0 top-1/2 -translate-y-1/2 -translate-x-3 z-10 w-8 h-8 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition opacity-0 group-hover:opacity-100"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          ref={scrollRef}
          className="flex items-stretch gap-3 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                className={`shrink-0 w-36 sm:w-40 rounded-2xl px-3 py-2.5 text-left transition border overflow-hidden ${
                  isActive
                    ? "bg-[#eef4ff] dark:bg-blue-950/40 border-blue-500 ring-2 ring-blue-500/20"
                    : "bg-[#f4f5f7] dark:bg-slate-900 border-slate-200/70 dark:border-slate-800 hover:bg-[#eceef2] dark:hover:bg-slate-800"
                }`}
              >
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">
                  {cat.label}
                </div>
                <div className="h-12 flex items-center justify-center overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cat.imageSrc}
                    alt={cat.label}
                    className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal rounded-lg"
                    loading="lazy"
                  />
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollBy(260)}
          aria-label="Scroll categories right"
          className="hidden sm:flex absolute right-0 top-1/2 -translate-y-1/2 translate-x-3 z-10 w-8 h-8 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
