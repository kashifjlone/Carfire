"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeBroadcastPayload, RealtimeEventName } from "./publish";

type EventListener = (payload: RealtimeBroadcastPayload) => void;
type StatusListener = (connected: boolean) => void;

interface SharedTopicEntry {
  channel: RealtimeChannel;
  connected: boolean;
  refCount: number;
  listeners: Map<RealtimeEventName, Set<EventListener>>;
  statusListeners: Set<StatusListener>;
}

const KNOWN_EVENTS: RealtimeEventName[] = [
  "new_lead",
  "lead_activity",
  "voice_signal",
];

let sharedClient: ReturnType<typeof createClient> | null = null;
const topicRegistry = new Map<string, SharedTopicEntry>();

export function isRealtimeBrowserConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  return Boolean(
    url &&
      !url.includes("mock-project") &&
      anonKey &&
      !anonKey.includes("mock")
  );
}

function getSharedSupabaseClient() {
  if (!sharedClient) {
    sharedClient = createClient();
  }
  return sharedClient;
}

function acquireTopicChannel(topic: string): SharedTopicEntry {
  const existing = topicRegistry.get(topic);
  if (existing) {
    existing.refCount += 1;
    return existing;
  }

  const supabase = getSharedSupabaseClient();
  const channel = supabase.channel(topic, {
    config: {
      broadcast: { self: false, ack: false },
    },
  });

  const entry: SharedTopicEntry = {
    channel,
    connected: false,
    refCount: 1,
    listeners: new Map(),
    statusListeners: new Set(),
  };

  for (const eventName of KNOWN_EVENTS) {
    channel.on("broadcast", { event: eventName }, (message) => {
      const payload = (message?.payload || {
        event: eventName,
        at: new Date().toISOString(),
      }) as RealtimeBroadcastPayload;
      const set = entry.listeners.get(eventName);
      if (!set) return;
      set.forEach((fn) => {
        try {
          fn(payload);
        } catch {
          // Isolate listener errors
        }
      });
    });
  }

  channel.subscribe((status) => {
    const isSub = status === "SUBSCRIBED";
    if (entry.connected !== isSub) {
      entry.connected = isSub;
      entry.statusListeners.forEach((cb) => cb(isSub));
    }
  });

  topicRegistry.set(topic, entry);
  return entry;
}

function releaseTopicChannel(topic: string) {
  const entry = topicRegistry.get(topic);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    topicRegistry.delete(topic);
    try {
      const supabase = getSharedSupabaseClient();
      void supabase.removeChannel(entry.channel);
    } catch {
      // Non-blocking cleanup
    }
  }
}

/**
 * Shared React hook that multiplexes all listeners for a given opaque Realtime
 * broadcast topic onto a single Supabase WebSocket channel per browser tab.
 */
export function useRealtimeSubscription(params: {
  topic: string | null | undefined;
  events: RealtimeEventName[];
  onEvent: (payload: RealtimeBroadcastPayload) => void;
  enabled?: boolean;
}): { connected: boolean } {
  const { topic, events, onEvent, enabled = true } = params;
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const eventsKey = events.join(",");

  useEffect(() => {
    if (!enabled || !topic || !isRealtimeBrowserConfigured()) {
      setConnected(false);
      return;
    }

    const entry = acquireTopicChannel(topic);
    setConnected(entry.connected);

    const statusHandler: StatusListener = (isSub) => {
      setConnected(isSub);
    };
    entry.statusListeners.add(statusHandler);

    const handler: EventListener = (payload) => {
      onEventRef.current(payload);
    };

    const eventList = eventsKey
      .split(",")
      .filter(Boolean) as RealtimeEventName[];

    for (const ev of eventList) {
      let set = entry.listeners.get(ev);
      if (!set) {
        set = new Set();
        entry.listeners.set(ev, set);
      }
      set.add(handler);
    }

    return () => {
      entry.statusListeners.delete(statusHandler);
      for (const ev of eventList) {
        entry.listeners.get(ev)?.delete(handler);
      }
      releaseTopicChannel(topic);
    };
  }, [enabled, topic, eventsKey]);

  return { connected };
}
