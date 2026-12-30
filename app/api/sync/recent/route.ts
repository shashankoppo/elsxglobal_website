export const dynamic = 'force-dynamic';

import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';

function clampLimit(raw: string | null): number {
  const value = Number(raw || 50);
  if (!Number.isFinite(value)) return 50;
  return Math.min(Math.max(Math.floor(value), 1), 100);
}

export async function GET(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const limit = clampLimit(url.searchParams.get('limit'));
  const channel = String(url.searchParams.get('channel') || '').trim();
  const kind = String(url.searchParams.get('kind') || '').trim();

  let catalogQuery = auth.supabase
    .from('cloud_catalog_events')
    .select('id, user_id, resource_id, kind, action, outcome, detail, created_at')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (kind) catalogQuery = catalogQuery.eq('kind', kind);

  let busQuery = auth.supabase
    .from('platform_bus_events')
    .select('id, channel, event_type, record_id, actor_user_id, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (channel) busQuery = busQuery.eq('channel', channel);

  const [catalog, bus] = await Promise.all([catalogQuery, busQuery]);
  if (catalog.error && bus.error) return err('UNAVAILABLE', 'Recent activity could not be loaded.', { status: 503 });
  const events = [
    ...((catalog.data || []) as Array<Record<string, unknown>>),
    ...((bus.data || []) as Array<Record<string, unknown>>),
  ]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, limit);
  return ok({ events, limit, channel: channel || null, kind: kind || null });
}
