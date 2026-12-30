import { emitDeskMutation } from '@/lib/bus/emit';

type RouteHandler = (req: Request, ctx?: unknown) => Promise<Response> | Response;

export type DeskEventChannel =
  | string
  | ((req: Request) => string | null | undefined | Promise<string | null | undefined>);

const MUTATION_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'] as const;

type MutationMethod = (typeof MUTATION_METHODS)[number];

type DeskHandlerBag = {
  GET?: RouteHandler;
  HEAD?: RouteHandler;
  POST?: RouteHandler;
  PUT?: RouteHandler;
  PATCH?: RouteHandler;
  DELETE?: RouteHandler;
  OPTIONS?: RouteHandler;
};

async function readMutationMeta(req: Request): Promise<{ action?: string; recordId?: string | null; payload: Record<string, unknown> }> {
  const url = new URL(req.url);
  const queryId = url.searchParams.get('id');
  if (req.method === 'GET' || req.method === 'HEAD') {
    return { recordId: queryId, payload: {} };
  }
  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const body = (await req.clone().json().catch(() => null)) as Record<string, unknown> | null;
    if (body && typeof body === 'object') {
      return {
        action: typeof body.action === 'string' ? body.action : undefined,
        recordId: String(body.id || body.recordId || queryId || '') || null,
        payload: {
          name: body.name || body.queueName || body.domain || null,
          action: body.action || null,
        },
      };
    }
  }
  return { recordId: queryId, payload: {} };
}

function asRouteHandler(value: unknown): RouteHandler | undefined {
  return typeof value === 'function' ? (value as RouteHandler) : undefined;
}

async function resolveDeskChannel(channel: DeskEventChannel, req: Request): Promise<string | null> {
  try {
    const value = typeof channel === 'function' ? await channel(req) : channel;
    const text = String(value || '').trim();
    return text || null;
  } catch {
    return null;
  }
}

function wrap(handler: RouteHandler | undefined, channel: DeskEventChannel): RouteHandler | undefined {
  if (!handler) return undefined;
  return async (req, ctx) => {
    const meta = await readMutationMeta(req);
    const resolved = await resolveDeskChannel(channel, req);
    const response = await handler(req, ctx);
    if (req.method !== 'GET' && req.method !== 'HEAD' && response.status < 400 && resolved) {
      void emitDeskMutation({
        channel: resolved,
        method: req.method,
        action: meta.action,
        recordId: meta.recordId,
        payload: meta.payload,
      }).catch(() => {
        /* bus must not fail the desk mutation */
      });
    }
    return response;
  };
}

export function withDeskEvents<T extends object>(channel: DeskEventChannel, handlers: T): T {
  const next: DeskHandlerBag & Record<string, unknown> = { ...(handlers as DeskHandlerBag) };
  for (const method of MUTATION_METHODS) {
    const handler = asRouteHandler(next[method as MutationMethod]);
    if (handler) {
      next[method] = wrap(handler, channel);
    }
  }
  return next as T;
}
