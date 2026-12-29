import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { listBusEventsSince } from '@/lib/bus/eventBus';

export const dynamic = 'force-dynamic';

const POLL_MS = 4_000;
const MAX_LIFETIME_MS = 5 * 60_000;
const MAX_STREAMS_PER_USER = 10;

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

  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | undefined;

  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    clearTimeout(lifetime);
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
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          close();
        }
      };

      const open = streams.get(user.id) || [];
      while (open.length >= MAX_STREAMS_PER_USER) open.shift()?.();
      streams.set(user.id, [...(streams.get(user.id) || []), close]);

      request.signal.addEventListener('abort', close, { once: true });
      if (request.signal.aborted) return close();
      // Bounded lifetime: the browser reconnects, and an abandoned stream cannot poll forever.
      lifetime = setTimeout(close, MAX_LIFETIME_MS);

      send('ready', { ok: true });
      let since = new Date(Date.now() - 5_000).toISOString();
      const tick = async () => {
        if (closed) return;
        const rows = await listBusEventsSince(supabase, since, 40);
        if (closed) return;
        if (rows.length) {
          since = String(rows[rows.length - 1]?.created_at || since);
          send('bus', { events: rows });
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
