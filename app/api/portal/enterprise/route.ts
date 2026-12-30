export const dynamic = 'force-dynamic';

import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { ENTERPRISE_DESKS, type EnterpriseKind } from '@/lib/portal/enterprise';
import { loadEnterpriseAccess } from '@/lib/portal/loadEnterprise';
import { sanitizeCatalogName } from '@/lib/catalog/names';
import { emitDeskEvent } from '@/lib/bus/emit';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import { nextRevision } from '@/lib/sync/crdt';

const KINDS = new Set(ENTERPRISE_DESKS.map((desk) => desk.kind));

function deskChannelForKind(kind: string): string {
  const desk = ENTERPRISE_DESKS.find((item) => item.kind === kind);
  return desk ? `desk.${desk.id}` : 'portal.catalog';
}

async function enterpriseDeskChannel(req: Request): Promise<string | null> {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return null;
    if (req.method === 'DELETE') {
      const id = String(new URL(req.url).searchParams.get('id') || '');
      if (!id) return null;
      const { data } = await auth.supabase
        .from('enterprise_portal_records')
        .select('kind')
        .eq('id', id)
        .eq('user_id', auth.userId)
        .maybeSingle();
      return data?.kind ? deskChannelForKind(String(data.kind)) : null;
    }
    const body = (await req.clone().json().catch(() => null)) as Record<string, unknown> | null;
    const kind = String(body?.kind || '');
    if (kind) return deskChannelForKind(kind);
    const id = String(body?.id || '');
    if (!id) return null;
    const { data } = await auth.supabase
      .from('enterprise_portal_records')
      .select('kind')
      .eq('id', id)
      .eq('user_id', auth.userId)
      .maybeSingle();
    return data?.kind ? deskChannelForKind(String(data.kind)) : null;
  } catch {
    return null;
  }
}

async function requireEnterprise(auth: Extract<Awaited<ReturnType<typeof requireAuth>>, { ok: true }>) {
  const enterprise = await loadEnterpriseAccess(auth.supabase, auth.userId);
  if (!enterprise) return err('FORBIDDEN', 'Enterprise desks open after an enterprise-tier plan is on this account.', { status: 403 });
  return null;
}

async function enterpriseGet(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const enterprise = await loadEnterpriseAccess(auth.supabase, auth.userId);
  const kind = String(new URL(request.url).searchParams.get('kind') || '');
  if (!kind) return ok({ enterprise, desks: enterprise ? ENTERPRISE_DESKS : [] });
  if (!enterprise) return err('FORBIDDEN', 'Enterprise desks open after an enterprise-tier plan is on this account.', { status: 403 });
  if (!KINDS.has(kind as EnterpriseKind)) return err('BAD_REQUEST', 'Unknown enterprise desk.', { status: 400 });

  if (kind === 'sla') {
    const { data, error } = await auth.supabase
      .from('support_tickets')
      .select('id, subject, title, status, priority, first_response_at, resolved_at, created_at')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) return err('UNAVAILABLE', 'SLA rows could not be loaded.', { status: 503 });
    return ok({ enterprise: true, kind, tickets: data || [] });
  }

  if (kind === 'audit') {
    const [catalog, lifecycle] = await Promise.all([
      auth.supabase.from('cloud_catalog_events').select('id, kind, action, detail, created_at').eq('user_id', auth.userId).order('created_at', { ascending: false }).limit(200),
      auth.supabase.from('account_lifecycle_events').select('id, journey, stage, actor, note, created_at').eq('user_id', auth.userId).order('created_at', { ascending: false }).limit(200),
    ]);
    return ok({
      enterprise: true,
      kind,
      events: [...(catalog.data || []), ...(lifecycle.data || [])],
    });
  }

  const { data, error } = await auth.supabase
    .from('enterprise_portal_records')
    .select('id, kind, name, status, payload, revision, created_at, updated_at')
    .eq('user_id', auth.userId)
    .eq('kind', kind)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) return err('UNAVAILABLE', 'Enterprise records could not be loaded.', { status: 503 });
  return ok({ enterprise: true, kind, records: data || [] });
}

async function enterprisePost(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const blocked = await requireEnterprise(auth);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const kind = String(body.kind || '');
  if (!KINDS.has(kind as EnterpriseKind)) return err('BAD_REQUEST', 'Unknown enterprise desk.', { status: 400 });

  if (kind === 'audit' && body.action === 'export') {
    const { data } = await auth.supabase
      .from('account_lifecycle_events')
      .select('id, journey, stage, actor, note, created_at')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(500);
    await emitDeskEvent({
      channel: 'portal.catalog',
      eventType: 'enterprise.audit.export',
      userId: auth.userId,
      payload: { rows: (data || []).length },
    });
    return ok({ exported: data || [], format: 'json' });
  }

  if (kind === 'support' && body.action === 'priority') {
    const ticketId = String(body.ticketId || '');
    const { data, error } = await auth.supabase
      .from('support_tickets')
      .update({ priority: 'urgent', updated_at: new Date().toISOString() })
      .eq('id', ticketId)
      .eq('user_id', auth.userId)
      .select('id, priority, status')
      .maybeSingle();
    if (error || !data) return err('NOT_FOUND', 'Ticket not found.', { status: 404 });
    await emitDeskEvent({
      channel: 'ops.ticket',
      eventType: 'enterprise.support.priority',
      userId: auth.userId,
      recordId: ticketId,
    });
    return ok({ ticket: data });
  }

  const name = sanitizeCatalogName(body.name);
  if (!name) return err('BAD_REQUEST', 'Name must be 2–63 characters of letters, numbers, or hyphens.', { status: 400 });
  const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
  const { data, error } = await auth.supabase
    .from('enterprise_portal_records')
    .insert({
      user_id: auth.userId,
      kind,
      name,
      status: 'recorded',
      payload,
      revision: 1,
    })
    .select('id, kind, name, status, payload, revision, created_at, updated_at')
    .single();
  if (error) {
    return err(error.code === '23505' ? 'CONFLICT' : 'UNAVAILABLE', error.code === '23505' ? 'That name is already on this desk.' : 'The enterprise record was not saved.', {
      status: error.code === '23505' ? 409 : 503,
    });
  }
  await emitDeskEvent({
    channel: 'portal.catalog',
    eventType: `enterprise.${kind}.create`,
    userId: auth.userId,
    recordId: data.id,
    payload: { kind, name },
  });
  return ok({ record: data });
}

async function enterprisePatch(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const blocked = await requireEnterprise(auth);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(body?.id || '');
  if (!id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
  const { data: current } = await auth.supabase
    .from('enterprise_portal_records')
    .select('id, kind, revision, payload, status')
    .eq('id', id)
    .eq('user_id', auth.userId)
    .maybeSingle();
  if (!current) return err('NOT_FOUND', 'Enterprise record not found.', { status: 404 });
  const revision = nextRevision(Number(current.revision) || 1);
  const { data, error } = await auth.supabase
    .from('enterprise_portal_records')
    .update({
      status: String(body?.status || current.status),
      payload: { ...((current.payload || {}) as Record<string, unknown>), ...((body?.payload || {}) as Record<string, unknown>) },
      revision,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('user_id', auth.userId)
    .select('id, kind, name, status, payload, revision, updated_at')
    .maybeSingle();
  if (error || !data) return err('UNAVAILABLE', 'The enterprise record was not updated.', { status: 503 });
  await emitDeskEvent({
    channel: 'portal.catalog',
    eventType: 'enterprise.record.update',
    userId: auth.userId,
    recordId: id,
    payload: { revision },
  });
  return ok({ record: data });
}

async function enterpriseDelete(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const blocked = await requireEnterprise(auth);
  if (blocked) return blocked;
  const id = String(new URL(request.url).searchParams.get('id') || '');
  if (!id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
  const { error } = await auth.supabase.from('enterprise_portal_records').delete().eq('id', id).eq('user_id', auth.userId);
  if (error) return err('UNAVAILABLE', 'The enterprise record was not deleted.', { status: 503 });
  await emitDeskEvent({
    channel: 'portal.catalog',
    eventType: 'enterprise.record.delete',
    userId: auth.userId,
    recordId: id,
  });
  return ok({ deleted: true });
}

const handlers = withDeskEvents(enterpriseDeskChannel, {
  GET: enterpriseGet,
  POST: enterprisePost,
  PATCH: enterprisePatch,
  DELETE: enterpriseDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
