'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { channelForPath, pathMatchesChannel } from '@/lib/sync/channels';
import { prefetchPlan } from '@/lib/sync/prefetch';
import { deskCommsForPath } from '@/lib/portal/desk-comms';

export type DeskSyncEvent = {
  id?: string;
  channel: string;
  event_type?: string;
  eventType?: string;
  record_id?: string | null;
  recordId?: string | null;
  payload?: Record<string, unknown>;
};

type Options = {
  path: string;
  onRemoteChange?: (events: DeskSyncEvent[]) => void;
  enabled?: boolean;
};

const prefetchInflight = new Map<string, Promise<void>>();

function channelsForPath(path: string): string[] {
  const primary = channelForPath(path);
  const planned = deskCommsForPath(path)?.subscribe || [];
  const unique = new Set<string>([primary, ...planned.filter((channel) => channel && channel !== 'portal.catalog')]);
  return Array.from(unique);
}

function eventMatchesDesk(path: string, channel: string, allowed: string[]): boolean {
  if (pathMatchesChannel(path, channel)) return true;
  return allowed.some((item) => channel === item || channel.startsWith(`${item}.`));
}

export function useDeskSync({ path, onRemoteChange, enabled = true }: Options) {
  const handler = useRef(onRemoteChange);
  handler.current = onRemoteChange;
  const [live, setLive] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const channel = channelForPath(path);
  const channelKey = channelsForPath(path).join('|');

  const prefetch = useCallback(async (target = path) => {
    const existing = prefetchInflight.get(target);
    if (existing) return existing;
    const run = (async () => {
      const plan = prefetchPlan(target);
      await Promise.all(
        plan.anticipate.map((api) => fetch(api, { credentials: 'include', cache: 'no-store' }).catch(() => null))
      );
    })().finally(() => {
      prefetchInflight.delete(target);
    });
    prefetchInflight.set(target, run);
    return run;
  }, [path]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const channels = channelKey.split('|').filter(Boolean);
    let source: EventSource | null = null;
    let stopped = false;
    let retryMs = 4_000;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      if (stopped) return;
      source?.close();
      source = new EventSource(`/api/sync/stream/?channel=${encodeURIComponent(channel)}`);
      source.addEventListener('ready', () => {
        retryMs = 4_000;
        setLive(true);
      });
      source.addEventListener('sync', (message) => {
        try {
          const parsed = JSON.parse((message as MessageEvent).data) as { events?: DeskSyncEvent[] };
          const events = (parsed.events || []).filter((event) =>
            eventMatchesDesk(path, String(event.channel || ''), channels)
          );
          if (!events.length) return;
          setLastEventAt(new Date().toISOString());
          handler.current?.(events);
          window.dispatchEvent(new CustomEvent('vaulthost:desk-sync', { detail: { path, events } }));
        } catch {
          /* ignore malformed frames */
        }
      });
      source.onerror = () => {
        setLive(false);
        source?.close();
        source = null;
        if (stopped) return;
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(30_000, retryMs * 2);
      };
    };

    connect();
    void prefetch(path);
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      source?.close();
    };
  }, [channel, channelKey, enabled, path, prefetch]);

  return { live, lastEventAt, channel, prefetch };
}

export function optimisticApply<T extends { id: string }>(rows: T[], next: T): T[] {
  const index = rows.findIndex((row) => row.id === next.id);
  if (index === -1) return [next, ...rows];
  const copy = rows.slice();
  copy[index] = { ...rows[index], ...next };
  return copy;
}
