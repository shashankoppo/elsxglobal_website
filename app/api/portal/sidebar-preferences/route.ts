export const dynamic = 'force-dynamic';

import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


function asBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  return fallback;
}

async function deskGet() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { data, error } = await auth.supabase
    .from('user_profiles')
    .select('portal_show_full_catalog')
    .eq('user_id', auth.userId)
    .maybeSingle();
  if (error) return ok({ showFullCatalog: true });
  return ok({ showFullCatalog: asBool(data?.portal_show_full_catalog, true) });
}

async function deskPut(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as { showFullCatalog?: unknown } | null;
  if (!body || typeof body.showFullCatalog !== 'boolean') {
    return err('BAD_REQUEST', 'showFullCatalog must be true or false.', { status: 400 });
  }
  const { data: existing } = await auth.supabase
    .from('user_profiles')
    .select('user_id')
    .eq('user_id', auth.userId)
    .maybeSingle();
  const patch = { portal_show_full_catalog: body.showFullCatalog, updated_at: new Date().toISOString() };
  const write = existing
    ? await auth.supabase.from('user_profiles').update(patch).eq('user_id', auth.userId)
    : await auth.supabase.from('user_profiles').insert({ user_id: auth.userId, ...patch });
  if (write.error) return err('UNAVAILABLE', 'The sidebar preference was not saved.', { status: 503 });
  return ok({ showFullCatalog: body.showFullCatalog });
}

const handlers = withDeskEvents('desk.preferences', { GET: deskGet, PUT: deskPut });
export const GET = handlers.GET;
export const PUT = handlers.PUT;
