"use client";

import React, { useState } from "react";
import { Megaphone, X } from "lucide-react";
import type { PlatformAnnouncement } from "@/lib/super-admin/announcements";

export function PlatformAnnouncementBanner({
  announcement,
}: {
  announcement: PlatformAnnouncement | null;
}) {
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  if (!announcement || !announcement.active || dismissedId === announcement.id) {
    return null;
  }

  const isWarning = announcement.severity === "warning";

  return (
    <div
      role="status"
      className={`px-6 py-2 text-xs font-medium flex items-center justify-between gap-3 shrink-0 border-b ${
        isWarning
          ? "bg-orange-50 dark:bg-orange-950/50 text-orange-950 dark:text-orange-200 border-orange-200 dark:border-orange-900"
          : "bg-blue-50 dark:bg-blue-950/40 text-blue-950 dark:text-blue-200 border-blue-200 dark:border-blue-900"
      }`}
    >
      <div className="flex items-center gap-2">
        <Megaphone className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
        <span>
          <strong className="font-bold">{announcement.title}:</strong> {announcement.message}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setDismissedId(announcement.id)}
        aria-label="Dismiss announcement"
        className="p-1 rounded hover:bg-black/10 transition shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
