export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { prefetchPlan } from '@/lib/sync/prefetch';

const inflight = new Map<string, Promise<Record<string, unknown>>>();

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const path = String(new URL(request.url).searchParams.get('path') || '/portal');
  if (!path.startsWith('/portal')) return err('BAD_REQUEST', 'Prefetch path must stay inside the portal.', { status: 400 });
  const plan = prefetchPlan(path);
  const key = `${auth.user.id}:${path}`;
  const existing = inflight.get(key);
  if (existing) return ok({ plan, snapshots: await existing, deduped: true });

  const run = (async () => {
    const snapshots: Record<string, unknown> = {};
    await Promise.all(
      plan.apis.slice(0, 3).map(async (api) => {
        try {
          const url = new URL(api, request.url);
          if (url.pathname.replace(/\/+$/, '') === '/api/sync/prefetch') {
            snapshots[api] = { error: 'skipped' };
            return;
          }
          const res = await fetch(url, { headers: { cookie: request.headers.get('cookie') || '' }, cache: 'no-store' });
          snapshots[api] = res.ok ? await res.json().catch(() => null) : { error: res.status };
        } catch {
          snapshots[api] = { error: 'unreachable' };
        }
      })
    );
    return snapshots;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, run);
  return ok({ plan, snapshots: await run });
}
