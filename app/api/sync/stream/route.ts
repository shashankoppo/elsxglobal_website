import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { listBusEventsSince } from '@/lib/bus/eventBus';
import { subscribeLive, type LiveSyncEvent } from '@/lib/sync/hub';
import { nextPollDelayMs, SYNC_IDLE_PING_MS, SYNC_POLL_MIN_MS } from '@/lib/sync/poll';

export const dynamic = 'force-dynamic';

const MAX_LIFETIME_MS = 5 * 60_000;
const MAX_STREAMS_PER_USER = 2;

const streams = new Map<string, Map<string, () => void>>();

export async function GET(request: NextRequest) {
  const supabase = createUserScopedClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const channelFilter = String(new URL(request.url).searchParams.get('channel') || '').trim();
  const channelKey = channelFilter || '*';
  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe: (() => void) | undefined;
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | undefined;
  let emptyStreak = 0;
  let polling = true;

  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    clearTimeout(lifetime);
    unsubscribe?.();
    const open = streams.get(user.id);
    if (open) {
      open.delete(channelKey);
      if (!open.size) streams.delete(user.id);
    }
    try {
      controllerRef?.close();
    } catch {
      /* already closed */
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controllerRef = controller;
      const send = (event: string, data: unknown, id?: string) => {
        if (closed) return;
        try {
          const prefix = id ? `id: ${id}\n` : '';
          controller.enqueue(encoder.encode(`${prefix}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          close();
        }
      };

      const userStreams = streams.get(user.id) || new Map<string, () => void>();
      userStreams.get(channelKey)?.();
      while (userStreams.size >= MAX_STREAMS_PER_USER) {
        const oldest = userStreams.keys().next().value;
        if (!oldest) break;
        userStreams.get(oldest)?.();
      }
      userStreams.set(channelKey, close);
      streams.set(user.id, userStreams);

      request.signal.addEventListener('abort', close, { once: true });
      if (request.signal.aborted) return close();
      lifetime = setTimeout(close, MAX_LIFETIME_MS);

      send('ready', { ok: true, pollMs: SYNC_POLL_MIN_MS, channel: channelKey });

      unsubscribe = subscribeLive(user.id, (event: LiveSyncEvent) => {
        if (channelFilter && event.channel !== channelFilter && !event.channel.startsWith(`${channelFilter}.`)) return;
        emptyStreak = 0;
        polling = true;
        send('sync', { events: [event] }, event.id || undefined);
      });

      const lastId = request.headers.get('last-event-id');
      let since = lastId ? new Date(Date.now() - 15_000).toISOString() : new Date(Date.now() - 2_000).toISOString();
      const tick = async () => {
        if (closed) return;
        if (!polling) {
          send('ping', { t: Date.now(), idle: true });
          timer = setTimeout(() => void tick(), SYNC_IDLE_PING_MS);
          return;
        }
        try {
          const rows = await listBusEventsSince(supabase, since, 80);
          if (closed) return;
          const events = channelFilter
            ? rows.filter((row) => String(row.channel || '') === channelFilter || String(row.channel || '').startsWith(`${channelFilter}.`))
            : rows;
          if (events.length) {
            emptyStreak = 0;
            since = String(events[events.length - 1]?.created_at || since);
            send('sync', { events }, String(events[events.length - 1]?.id || ''));
          } else {
            emptyStreak += 1;
            send('ping', { t: Date.now() });
          }
        } catch {
          emptyStreak += 1;
        }
        const delay = nextPollDelayMs(emptyStreak);
        if (delay == null) {
          polling = false;
          send('idle', { reason: 'no-data' });
          timer = setTimeout(() => void tick(), SYNC_IDLE_PING_MS);
          return;
        }
        if (!closed) timer = setTimeout(() => void tick(), delay);
      };
      timer = setTimeout(() => void tick(), SYNC_POLL_MIN_MS);
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
