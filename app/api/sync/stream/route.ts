import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { listBusEventsSince } from '@/lib/bus/eventBus';
import { subscribeLive, type LiveSyncEvent } from '@/lib/sync/hub';

export const dynamic = 'force-dynamic';

const POLL_MS = 400;
const MAX_LIFETIME_MS = 5 * 60_000;
const MAX_STREAMS_PER_USER = 12;

const streams = new Map<string, Array<() => void>>();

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
  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe: (() => void) | undefined;
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | undefined;

  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    clearTimeout(lifetime);
    unsubscribe?.();
    const open = (streams.get(user.id) || []).filter((fn) => fn !== close);
    if (open.length) streams.set(user.id, open);
    else streams.delete(user.id);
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

      const open = streams.get(user.id) || [];
      while (open.length >= MAX_STREAMS_PER_USER) open.shift()?.();
      streams.set(user.id, [...(streams.get(user.id) || []), close]);

      request.signal.addEventListener('abort', close, { once: true });
      if (request.signal.aborted) return close();
      lifetime = setTimeout(close, MAX_LIFETIME_MS);

      send('ready', { ok: true, pollMs: POLL_MS, channel: channelFilter || '*' });

      unsubscribe = subscribeLive(user.id, (event: LiveSyncEvent) => {
        if (channelFilter && event.channel !== channelFilter && !event.channel.startsWith(`${channelFilter}.`)) return;
        send('sync', { events: [event] }, event.id || undefined);
      });

      const lastId = request.headers.get('last-event-id');
      let since = lastId ? new Date(Date.now() - 15_000).toISOString() : new Date(Date.now() - 2_000).toISOString();
      const tick = async () => {
        if (closed) return;
        const rows = await listBusEventsSince(supabase, since, 80);
        if (closed) return;
        const events = channelFilter
          ? rows.filter((row) => String(row.channel || '') === channelFilter || String(row.channel || '').startsWith(`${channelFilter}.`))
          : rows;
        if (events.length) {
          since = String(events[events.length - 1]?.created_at || since);
          send('sync', { events }, String(events[events.length - 1]?.id || ''));
        } else {
          send('ping', { t: Date.now() });
        }
        if (!closed) timer = setTimeout(() => void tick(), POLL_MS);
      };
      timer = setTimeout(() => void tick(), POLL_MS);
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
