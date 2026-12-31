"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useDealerRealtimeEvent } from "@/components/admin/DealerRealtimeProvider";

export function NewLeadBadge({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState<number>(initialCount);

  const refresh = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const res = await fetch("/api/admin/leads/summary", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { newLeadsCount?: number };
      if (typeof json.newLeadsCount === "number") {
        setCount(json.newLeadsCount);
      }
    } catch {
      // Non-blocking background refresh
    }
  }, []);

  const { connected: realtimeConnected } = useDealerRealtimeEvent(
    ["new_lead"],
    () => {
      void refresh();
    }
  );

  useEffect(() => {
    const intervalMs = realtimeConnected ? 120_000 : 20_000;
    const interval = setInterval(() => void refresh(), intervalMs);
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh, realtimeConnected]);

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
