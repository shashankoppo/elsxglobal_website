'use client';

import { useEffect, useRef } from 'react';

export type PlatformBusEvent = {
  id: string;
  channel: string;
  event_type: string;
  model_id?: string | null;
  record_id?: string | null;
  payload?: Record<string, unknown>;
  created_at?: string;
};

type Listener = (events: PlatformBusEvent[]) => void;

const listeners = new Set<Listener>();
let source: EventSource | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryMs = 4_000;

function connect() {
  if (source || !listeners.size || document.hidden) return;
  source = new EventSource('/api/bus/stream/');
  source.addEventListener('ready', () => {
    retryMs = 4_000;
  });
  source.addEventListener('bus', (message) => {
    try {
      const parsed = JSON.parse((message as MessageEvent).data) as { events?: PlatformBusEvent[] };
      const events = parsed.events;
      if (events?.length) listeners.forEach((listener) => listener(events));
    } catch {
      /* ignore malformed frames */
    }
  });
  source.onerror = () => {
    source?.close();
    source = null;
    if (!listeners.size || document.hidden) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, retryMs);
    retryMs = Math.min(30_000, retryMs * 2);
  };
}

function disconnect() {
  clearTimeout(retryTimer);
  source?.close();
  source = null;
}

function onVisibility() {
  clearTimeout(idleTimer);
  if (document.hidden) idleTimer = setTimeout(disconnect, 30_000);
  else connect();
}

/** One shared live-update stream per tab, paused while the tab is hidden. */
export function usePlatformBus(onEvents: Listener, enabled = true) {
  const handler = useRef(onEvents);
  handler.current = onEvents;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const listener: Listener = (events) => handler.current(events);
    if (!listeners.size) document.addEventListener('visibilitychange', onVisibility);
    listeners.add(listener);
    connect();
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        document.removeEventListener('visibilitychange', onVisibility);
        clearTimeout(idleTimer);
        disconnect();
      }
    };
  }, [enabled]);
}
