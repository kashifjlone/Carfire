"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, BadgeDollarSign, Search, SlidersHorizontal, ChevronDown } from "lucide-react";

interface MakeModelOption {
  make: string;
  models: string[];
}

interface StorefrontHeroSearchProps {
  makeModels: MakeModelOption[];
  totalCount: number;
  primaryColor?: string;
}

const BODY_TYPES = [
  { value: "", label: "Any" },
  { value: "suv", label: "SUV" },
  { value: "sedan", label: "Sedan" },
  { value: "hatch", label: "Hatchback" },
  { value: "ute", label: "Ute" },
  { value: "wagon", label: "Wagon" },
  { value: "coupe", label: "Coupe" },
  { value: "van", label: "Van" },
];

export function StorefrontHeroSearch({
  makeModels,
  totalCount,
  primaryColor = "#2563eb",
}: StorefrontHeroSearchProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [body, setBody] = useState(searchParams.get("body") || "");
  const [make, setMake] = useState(searchParams.get("make") || "");
  const [model, setModel] = useState(searchParams.get("model") || "");

  const availableModels = useMemo(() => {
    if (!make) {
      return Array.from(new Set(makeModels.flatMap((m) => m.models))).sort();
    }
    return makeModels.find((m) => m.make === make)?.models || [];
  }, [make, makeModels]);

  const handleMakeChange = (nextMake: string) => {
    setMake(nextMake);
    if (nextMake) {
      const validModels = makeModels.find((m) => m.make === nextMake)?.models || [];
      if (!validModels.includes(model)) {
        setModel("");
      }
    } else {
      setModel("");
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    if (body) params.set("body", body);
    else params.delete("body");

    if (make) params.set("make", make);
    else params.delete("make");

    if (model) params.set("model", model);
    else params.delete("model");

    params.set("page", "1");
    router.push(`/storefront?${params.toString()}#catalog`);
  };

  return (
    <div className="max-w-4xl mx-auto -mt-12 relative z-20 px-4">
      <form
        onSubmit={handleSearch}
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden"
      >
        {/* Top Buy / Sell Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-center gap-2 py-3.5 text-sm font-bold text-slate-900 dark:text-white border-b-2 border-blue-600">
            <KeyRound className="w-4 h-4 text-blue-600" />
            <span>Buy</span>
          </div>
          <Link
            href="/sell-your-car"
            className="flex items-center justify-center gap-2 py-3.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
          >
            <BadgeDollarSign className="w-4 h-4" />
            <span>Sell</span>
          </Link>
        </div>

        {/* Search Fields: Body Type (before Make) -> Make -> Model -> Search */}
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] gap-3 sm:gap-4 items-center">
          {/* 1. Body Type */}
          <div className="relative px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
            <label
              htmlFor="hero-body-type"
              className="block text-[11px] font-bold text-slate-800 dark:text-slate-200"
            >
              Body Type
            </label>
            <div className="relative flex items-center">
              <select
                id="hero-body-type"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full appearance-none bg-transparent pr-6 py-0.5 text-sm text-slate-600 dark:text-slate-300 font-medium focus:outline-none cursor-pointer"
              >
                {BODY_TYPES.map((bt) => (
                  <option key={bt.value || "any"} value={bt.value} className="bg-white dark:bg-slate-900">
                    {bt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-0" />
            </div>
          </div>

          {/* 2. Make */}
          <div className="relative px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
            <label
              htmlFor="hero-make"
              className="block text-[11px] font-bold text-slate-800 dark:text-slate-200"
            >
              Make
            </label>
            <div className="relative flex items-center">
              <select
                id="hero-make"
                value={make}
                onChange={(e) => handleMakeChange(e.target.value)}
                className="w-full appearance-none bg-transparent pr-6 py-0.5 text-sm text-slate-600 dark:text-slate-300 font-medium focus:outline-none cursor-pointer"
              >
                <option value="" className="bg-white dark:bg-slate-900">
                  Any
                </option>
                {makeModels.map((m) => (
                  <option key={m.make} value={m.make} className="bg-white dark:bg-slate-900">
                    {m.make}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-0" />
            </div>
          </div>

          {/* 3. Model */}
          <div className="relative px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
            <label
              htmlFor="hero-model"
              className="block text-[11px] font-bold text-slate-800 dark:text-slate-200"
            >
              Model
            </label>
            <div className="relative flex items-center">
              <select
                id="hero-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full appearance-none bg-transparent pr-6 py-0.5 text-sm text-slate-600 dark:text-slate-300 font-medium focus:outline-none cursor-pointer"
              >
                <option value="" className="bg-white dark:bg-slate-900">
                  Any
                </option>
                {availableModels.map((mod) => (
                  <option key={mod} value={mod} className="bg-white dark:bg-slate-900">
                    {mod}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-0" />
            </div>
          </div>

          {/* 4. Filter Icon + Search Pill Button */}
          <div className="flex items-center gap-2.5 sm:col-span-2 lg:col-span-1">
            <a
              href="#catalog"
              title="More filters"
              className="w-11 h-11 rounded-full border border-blue-600/30 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-center shrink-0 transition"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </a>

            <button
              type="submit"
              style={{ backgroundColor: primaryColor }}
              className="flex-1 lg:flex-initial inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-white text-sm font-bold shadow-md hover:opacity-95 transition whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>
                Search {totalCount} {totalCount === 1 ? "car" : "cars"}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
