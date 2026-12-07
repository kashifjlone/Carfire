"use client";

import React, { useEffect, useState } from "react";

export function NewLeadBadge({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState<number>(initialCount);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch("/api/admin/leads/summary", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { newLeadsCount?: number };
        if (active && typeof json.newLeadsCount === "number") {
          setCount(json.newLeadsCount);
        }
      } catch {
        // Non-blocking background refresh
      }
    };

    const interval = setInterval(refresh, 20000);
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  if (count <= 0) return null;

  return (
    <span
      title={`${count} new buyer enquiries awaiting response`}
      className="ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black bg-rose-500 text-white shadow-sm animate-pulse"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
