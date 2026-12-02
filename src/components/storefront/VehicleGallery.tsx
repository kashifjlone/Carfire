"use client";

import React, { useState } from "react";

interface VehicleGalleryProps {
  title: string;
  media: Array<{
    storage_key: string;
    alt_text?: string | null;
  }>;
  publicBaseUrl: string;
}

export function VehicleGallery({ title, media, publicBaseUrl }: VehicleGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  const cleanBase = publicBaseUrl.replace(/\/+$/, "");
  const resolvedUrls = media.map((m) =>
    m.storage_key.startsWith("http") ? m.storage_key : `${cleanBase}/${m.storage_key}`
  );

  if (resolvedUrls.length === 0) {
    return (
      <div className="aspect-[16/10] bg-slate-900 rounded-3xl overflow-hidden flex items-center justify-center border border-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/placeholder-car.svg"
          alt={title}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const activeUrl = resolvedUrls[activeIndex] || resolvedUrls[0];

  return (
    <div className="space-y-3">
      <div className="aspect-[16/10] bg-slate-900 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={activeUrl}
          alt={media[activeIndex]?.alt_text || title}
          className="w-full h-full object-cover"
        />
      </div>

      {resolvedUrls.length > 1 && (
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
          {resolvedUrls.map((url, idx) => (
            <button
              key={url}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`aspect-[16/10] rounded-xl overflow-hidden border-2 transition ${
                idx === activeIndex
                  ? "border-blue-600 ring-2 ring-blue-500/30"
                  : "border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`${title} photo ${idx + 1}`} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
