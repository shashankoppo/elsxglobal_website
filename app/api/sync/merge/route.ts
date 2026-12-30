export const dynamic = 'force-dynamic';

import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { mergeMetadata, nextRevision } from '@/lib/sync/crdt';
import { emitDeskEvent } from '@/lib/bus/emit';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

async function mergeDeskChannel(req: Request): Promise<string | null> {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return null;
    const body = (await req.clone().json().catch(() => null)) as { id?: string } | null;
    if (!body?.id) return null;
    const { data } = await auth.supabase
      .from('cloud_catalog_resources')
      .select('kind')
      .eq('id', body.id)
      .eq('user_id', auth.userId)
      .maybeSingle();
    const kind = String(data?.kind || '');
    return kind ? `desk.${kind}` : null;
  } catch {
    return null;
  }
}

async function mergePost(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as {
    id?: string;
    revision?: number;
    metadata?: Record<string, unknown>;
  } | null;
  if (!body?.id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
  const { data: current, error } = await auth.supabase
    .from('cloud_catalog_resources')
    .select('id, kind, name, metadata, revision, user_id')
    .eq('id', body.id)
    .eq('user_id', auth.userId)
    .maybeSingle();
  if (error || !current) return err('NOT_FOUND', 'That record is not on this account.', { status: 404 });
  const localRev = Number(current.revision) || 1;
  const remoteRev = Number(body.revision) || 0;
  const merged = mergeMetadata(
    (current.metadata || {}) as Record<string, unknown>,
    (body.metadata || {}) as Record<string, unknown>,
    localRev,
    remoteRev,
    auth.userId
  );
  const revision = nextRevision(Math.max(localRev, remoteRev));
  const { data, error: writeError } = await auth.supabase
    .from('cloud_catalog_resources')
    .update({ metadata: merged, revision, actor_id: auth.userId, updated_at: new Date().toISOString() })
    .eq('id', body.id)
    .eq('user_id', auth.userId)
    .select('id, kind, name, status, environment, metadata, revision, updated_at')
    .maybeSingle();
  if (writeError || !data) return err('UNAVAILABLE', 'The merged record was not saved.', { status: 503 });
  await emitDeskEvent({
    channel: 'portal.catalog',
    eventType: 'portal.catalog.merge',
    userId: auth.userId,
    recordId: String(data.id),
    payload: { kind: data.kind, revision },
  });
  return ok({ resource: data, merged: true });
}

const handlers = withDeskEvents(mergeDeskChannel, { POST: mergePost });
export const POST = handlers.POST;
