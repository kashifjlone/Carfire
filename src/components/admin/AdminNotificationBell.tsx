"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type {
  NotificationLeadItem,
  NotificationTaskItem,
} from "@/app/api/admin/notifications/route";
import { useDealerRealtimeEvent } from "@/components/admin/DealerRealtimeProvider";

interface AdminNotificationBellProps {
  initialUnreadCount: number;
}

interface LiveToast {
  id: string;
  title: string;
  subtitle: string;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function playSubtleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Browser autoplay policies may block sound before user interaction
  }
}

export function AdminNotificationBell({ initialUnreadCount }: AdminNotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [newLeads, setNewLeads] = useState<NotificationLeadItem[]>([]);
  const [dueTasks, setDueTasks] = useState<NotificationTaskItem[]>([]);
  const [toasts, setToasts] = useState<LiveToast[]>([]);
  const [desktopPerm, setDesktopPerm] = useState<NotificationPermission | "unsupported">(
    "default"
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const seenLeadIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setDesktopPerm(Notification.permission);
    } else {
      setDesktopPerm("unsupported");
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        unreadCount: number;
        newLeads: NotificationLeadItem[];
        dueTasks: NotificationTaskItem[];
      };

      setUnreadCount(data.unreadCount);
      setNewLeads(data.newLeads || []);
      setDueTasks(data.dueTasks || []);

      const currentIds = new Set((data.newLeads || []).map((l) => l.id));

      if (seenLeadIdsRef.current === null) {
        // First fetch: seed baseline so existing leads do not spam toast alerts on page load
        seenLeadIdsRef.current = currentIds;
        return;
      }

      const newlyArrived = (data.newLeads || []).filter(
        (l) => !seenLeadIdsRef.current?.has(l.id)
      );

      if (newlyArrived.length > 0) {
        newlyArrived.forEach((lead) => seenLeadIdsRef.current?.add(lead.id));
        playSubtleChime();

        const freshToasts: LiveToast[] = newlyArrived.slice(0, 2).map((lead) => ({
          id: lead.id,
          title: `New Lead: ${lead.buyerName}`,
          subtitle: `${lead.vehicleTitle}${lead.buyerPhone ? ` • ${lead.buyerPhone}` : ""}`,
        }));

        setToasts((prev) => [...freshToasts, ...prev].slice(0, 3));

        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          const top = newlyArrived[0];
          new Notification(`New CRM Lead: ${top.buyerName}`, {
            body: `${top.vehicleTitle}${top.buyerPhone ? ` (${top.buyerPhone})` : ""}`,
          });
        }
      }
    } catch {
      // Silent retry on next poll
    }
  }, []);

  const { connected: realtimeConnected } = useDealerRealtimeEvent(
    ["new_lead", "lead_activity"],
    () => {
      void fetchNotifications();
    }
  );

  useEffect(() => {
    void fetchNotifications();
    const intervalMs = realtimeConnected ? 120_000 : 25_000;
    const interval = window.setInterval(() => {
      void fetchNotifications();
    }, intervalMs);

    const onFocus = () => {
      void fetchNotifications();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchNotifications, realtimeConnected]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isOpen]);

  const requestDesktopNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setDesktopPerm(perm);
    } catch {
      // Ignore permission prompt cancellation
    }
  };

  return (
    <>
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={() => {
            setIsOpen((prev) => !prev);
            void fetchNotifications();
          }}
          aria-label="CRM Notifications"
          className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
        >
          {unreadCount > 0 ? (
            <BellRing className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl z-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  Live CRM Alerts
                </h3>
                <p className="text-[11px] text-slate-500">
                  Auto-checks every 25s + email alerts active
                </p>
              </div>
              <Link
                href="/admin/leads"
                onClick={() => setIsOpen(false)}
                className="text-[11px] font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
              >
                Open CRM <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            {desktopPerm === "default" && (
              <div className="px-4 py-2.5 bg-blue-50/80 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/40 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-blue-900 dark:text-blue-200">
                  Want instant browser popup alerts for new leads?
                </span>
                <button
                  type="button"
                  onClick={requestDesktopNotifications}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition"
                >
                  Enable
                </button>
              </div>
            )}

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {/* New Leads Section */}
              <div className="p-3">
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <UserPlus className="w-3 h-3 text-blue-500" />
                    New Enquiries ({newLeads.length})
                  </span>
                </div>
                {newLeads.length === 0 ? (
                  <p className="text-xs text-slate-400 px-1 py-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    All caught up — no unread new leads.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {newLeads.slice(0, 5).map((lead) => (
                      <Link
                        key={lead.id}
                        href={`/admin/leads/${lead.id}`}
                        onClick={() => setIsOpen(false)}
                        className="block p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {lead.buyerName}
                          </span>
                          <span className="text-[10px] font-semibold text-blue-600 shrink-0">
                            {formatRelativeTime(lead.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {lead.vehicleTitle}
                        </p>
                        {lead.buyerPhone && (
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {lead.buyerPhone}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Follow-Up Tasks Section */}
              <div className="p-3">
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <CalendarClock className="w-3 h-3 text-amber-500" />
                    Due Follow-Up Tasks ({dueTasks.length})
                  </span>
                </div>
                {dueTasks.length === 0 ? (
                  <p className="text-xs text-slate-400 px-1 py-1.5">
                    No overdue or upcoming tasks in the next 48 hours.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {dueTasks.slice(0, 5).map((task) => (
                      <Link
                        key={task.id}
                        href="/admin/leads"
                        onClick={() => setIsOpen(false)}
                        className={`block p-2.5 rounded-xl border transition ${
                          task.isOverdue
                            ? "bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40"
                            : "bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {task.title}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                              task.isOverdue
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {task.isOverdue ? "Overdue" : "Due soon"}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Due: {new Date(task.dueDate).toLocaleDateString("en-AU")}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Real-Time Toast Container */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-2xl border border-slate-700 p-4 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4 text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-extrabold text-white truncate">
                  {toast.title}
                </p>
                <p className="text-[11px] text-slate-300 truncate mt-0.5">
                  {toast.subtitle}
                </p>
                <Link
                  href={`/admin/leads/${toast.id}`}
                  onClick={() =>
                    setToasts((prev) => prev.filter((item) => item.id !== toast.id))
                  }
                  className="inline-flex items-center gap-1 mt-2 text-[11px] font-bold text-blue-400 hover:text-blue-300"
                >
                  Open in CRM →
                </Link>
              </div>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== toast.id))
                }
                aria-label="Dismiss notification"
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
