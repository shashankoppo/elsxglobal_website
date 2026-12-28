import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { listBusEventsSince } from '@/lib/bus/eventBus';

export const dynamic = 'force-dynamic';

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
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      send('ready', { ok: true });
      let since = new Date(Date.now() - 5_000).toISOString();
      const tick = async () => {
        if (closed) return;
        const rows = await listBusEventsSince(supabase, since, 40);
        if (rows.length) {
          since = String(rows[rows.length - 1]?.created_at || since);
          send('bus', { events: rows });
        } else {
          send('ping', { t: Date.now() });
        }
      };
      const timer = setInterval(() => {
        void tick();
      }, 2500);
      request.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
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
