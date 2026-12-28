'use client';

import { useEffect } from 'react';

export type PlatformBusEvent = {
  id: string;
  channel: string;
  event_type: string;
  model_id?: string | null;
  record_id?: string | null;
  payload?: Record<string, unknown>;
  created_at?: string;
};

export function usePlatformBus(onEvents: (events: PlatformBusEvent[]) => void, enabled = true) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const source = new EventSource('/api/bus/stream/');
    source.addEventListener('bus', (message) => {
      try {
        const parsed = JSON.parse((message as MessageEvent).data) as { events?: PlatformBusEvent[] };
        if (parsed.events?.length) onEvents(parsed.events);
      } catch {
        /* ignore malformed frames */
      }
    });
    return () => source.close();
  }, [enabled, onEvents]);
}
