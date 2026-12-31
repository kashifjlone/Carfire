"use client";

import React, { createContext, useContext, useMemo } from "react";
import { useRealtimeSubscription } from "@/lib/realtime/client";
import type { RealtimeBroadcastPayload, RealtimeEventName } from "@/lib/realtime/publish";

interface DealerRealtimeContextValue {
  dealerTopic: string | null;
  connected: boolean;
}

const DealerRealtimeContext = createContext<DealerRealtimeContextValue>({
  dealerTopic: null,
  connected: false,
});

/**
 * Maintains ONE shared Supabase Realtime WebSocket channel for the entire
 * authenticated dealership admin tab (Notification Bell, New Lead Badge,
 * Live Voice Dock, and Unified CRM Chat Hub all reuse this single socket).
 */
export function DealerRealtimeProvider({
  topic,
  children,
}: {
  topic: string | null;
  children: React.ReactNode;
}) {
  const { connected } = useRealtimeSubscription({
    topic,
    events: ["new_lead"],
    onEvent: () => {
      // Keeps the shared tenant WebSocket channel subscribed across route transitions
    },
    enabled: Boolean(topic),
  });

  const value = useMemo(
    () => ({ dealerTopic: topic, connected }),
    [topic, connected]
  );

  return (
    <DealerRealtimeContext.Provider value={value}>
      {children}
    </DealerRealtimeContext.Provider>
  );
}

export function useDealerRealtimeContext(): DealerRealtimeContextValue {
  return useContext(DealerRealtimeContext);
}

/**
 * Subscribes any component inside `/admin/*` to real-time push events for the
 * authenticated dealership without prop-drilling or opening extra sockets.
 */
export function useDealerRealtimeEvent(
  events: RealtimeEventName[],
  onEvent: (payload: RealtimeBroadcastPayload) => void,
  enabled = true
): { connected: boolean } {
  const { dealerTopic } = useDealerRealtimeContext();
  return useRealtimeSubscription({
    topic: dealerTopic,
    events,
    onEvent,
    enabled: enabled && Boolean(dealerTopic),
  });
}
