export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { asRecord, asText, sanitizeCatalogName } from '@/lib/catalog/names';
import {
  createCatalogResource,
  deleteCatalogResource,
  executeCatalogAction,
  listCatalogResources,
} from '@/lib/catalog/runtime';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import {
  isNetworkDeskKind,
  pickPoolOrigin,
  probePatch,
  runDeskProbe,
  serializeOriginProbes,
  type NetworkDeskKind,
} from '@/lib/network/probes';

type Resource = {
  id: string;
  kind: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
  revision: number;
  created_at: string;
  updated_at: string;
};

type EventRow = {
  id: string;
  action: string;
  outcome: string;
  detail: string;
  created_at: string;
};

type Store = {
  resources: Resource[];
  events: EventRow[];
};

const memory = globalThis as unknown as { __vhNetworkDesk?: Map<string, Store> };

function storeFor(userId: string): Store {
  if (!memory.__vhNetworkDesk) memory.__vhNetworkDesk = new Map();
  const existing = memory.__vhNetworkDesk.get(userId);
  if (existing) return existing;
  const next: Store = { resources: [], events: [] };
  memory.__vhNetworkDesk.set(userId, next);
  return next;
}

function nowIso() {
  return new Date().toISOString();
}

function writeMemoryEvent(userId: string, action: string, detail: string) {
  storeFor(userId).events.unshift({
    id: crypto.randomUUID(),
    action,
    outcome: 'saved',
    detail: detail.slice(0, 300),
    created_at: nowIso(),
  });
  storeFor(userId).events = storeFor(userId).events.slice(0, 80);
}

async function listRows(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  kind: string,
): Promise<{ adapter: 'catalog' | 'in-process'; resources: Resource[] }> {
  const listed = await listCatalogResources(supabase, userId, kind);
  if (!listed.error) {
    return {
      adapter: 'catalog',
      resources: ((listed.data || []) as Resource[]).map((row) => ({
        ...row,
        metadata: asRecord(row.metadata),
      })),
    };
  }
  return {
    adapter: 'in-process',
    resources: storeFor(userId).resources.filter((row) => row.kind === kind),
  };
}

async function listEvents(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  kind: string,
  adapter: 'catalog' | 'in-process',
): Promise<EventRow[]> {
  if (adapter === 'in-process') return storeFor(userId).events;
  const { data } = await supabase
    .from('cloud_catalog_events')
    .select('id, action, outcome, detail, created_at')
    .eq('user_id', userId)
    .eq('kind', kind)
    .order('created_at', { ascending: false })
    .limit(50);
  return (data || []) as EventRow[];
}

async function saveMetadata(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  kind: string,
  id: string,
  adapter: 'catalog' | 'in-process',
  patch: Record<string, unknown>,
  status?: string,
) {
  if (adapter === 'catalog') {
    let last: Awaited<ReturnType<typeof executeCatalogAction>> | null = null;
    for (const [key, value] of Object.entries(patch)) {
      last = await executeCatalogAction(supabase, userId, {
        kind,
        id,
        action: 'settings',
        payload: { key, value: typeof value === 'string' ? value : JSON.stringify(value) },
      });
      if ('error' in last && last.error) return last;
    }
    if (status === 'disabled') last = await executeCatalogAction(supabase, userId, { kind, id, action: 'disable' });
    if (status === 'recorded') last = await executeCatalogAction(supabase, userId, { kind, id, action: 'enable' });
    return last || { error: 'The desk action was not saved.', status: 503 as const };
  }
  const row = storeFor(userId).resources.find((item) => item.id === id && item.kind === kind);
  if (!row) return { error: 'That record is not on this desk.', status: 404 as const };
  row.metadata = { ...row.metadata, ...patch };
  if (status) row.status = status;
  row.revision += 1;
  row.updated_at = nowIso();
  writeMemoryEvent(userId, 'save', `Updated ${row.name}`);
  return { resource: row };
}

async function deskGet(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const kind = String(new URL(req.url).searchParams.get('kind') || '');
  if (!isNetworkDeskKind(kind)) return err('BAD_REQUEST', 'Unknown desk.', { status: 400 });
  try {
    const listed = await listRows(auth.supabase, auth.userId, kind);
    const events = await listEvents(auth.supabase, auth.userId, kind, listed.adapter);
    return ok({
      kind,
      adapter: listed.adapter,
      catalogConnected: listed.adapter === 'catalog',
      resources: listed.resources,
      events,
    });
  } catch {
    return err('UNAVAILABLE', 'This desk could not be loaded.', { status: 503 });
  }
}

async function deskPost(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const kind = String(body.kind || '');
  if (!isNetworkDeskKind(kind)) return err('BAD_REQUEST', 'Unknown desk.', { status: 400 });
  const action = String(body.action || 'create');
  const listed = await listRows(auth.supabase, auth.userId, kind);
  const adapter = listed.adapter;

  try {
    if (action === 'create') {
      const name = sanitizeCatalogName(body.name);
      if (!name) return err('BAD_REQUEST', 'Name must be 2–63 characters of letters, numbers, or hyphens.', { status: 400 });
      const metadata = asRecord(body.metadata);
      if (adapter === 'catalog') {
        const created = await createCatalogResource(auth.supabase, auth.userId, {
          kind,
          name,
          environment: asText(body.environment, 40) || null,
          metadata,
        });
        if ('error' in created && created.error) return err(created.status === 409 ? 'CONFLICT' : 'BAD_REQUEST', created.error, { status: created.status || 400 });
        return ok({ resource: created.resource, adapter });
      }
      if (storeFor(auth.userId).resources.some((row) => row.kind === kind && row.name === name)) {
        return err('CONFLICT', 'That name is already on this desk.', { status: 409 });
      }
      const resource: Resource = {
        id: crypto.randomUUID(),
        kind,
        name,
        status: 'recorded',
        environment: asText(body.environment, 40) || null,
        metadata,
        revision: 1,
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      storeFor(auth.userId).resources.unshift(resource);
      writeMemoryEvent(auth.userId, 'create', `Created ${name}`);
      return ok({ resource, adapter });
    }

    const id = String(body.id || '');
    if (!id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
    const current = listed.resources.find((row) => row.id === id);
    if (!current) return err('NOT_FOUND', 'That record is not on this desk.', { status: 404 });

    if (action === 'save') {
      const saved = await saveMetadata(auth.supabase, auth.userId, kind, id, adapter, asRecord(body.metadata), asText(body.status, 20) || undefined);
      if ('error' in saved && saved.error) return err('UNAVAILABLE', String(saved.error), { status: saved.status || 503 });
      return ok({ resource: 'resource' in saved ? saved.resource : current, adapter });
    }

    if (action === 'enable' || action === 'disable') {
      if (adapter === 'catalog') {
        const result = await executeCatalogAction(auth.supabase, auth.userId, { kind, id, action });
        if ('error' in result && result.error) return err('BAD_REQUEST', result.error, { status: result.status || 400 });
        return ok({ resource: result.resource, adapter });
      }
      const row = storeFor(auth.userId).resources.find((item) => item.id === id);
      if (!row) return err('NOT_FOUND', 'That record is not on this desk.', { status: 404 });
      row.status = action === 'disable' ? 'disabled' : 'recorded';
      row.updated_at = nowIso();
      writeMemoryEvent(auth.userId, action, `${action} ${row.name}`);
      return ok({ resource: row, adapter });
    }

    if (action === 'probe' || action === 'run_test') {
      const probed = await runDeskProbe(kind as NetworkDeskKind, { ...current.metadata, ...asRecord(body.payload) });
      if ('error' in probed) return err('BAD_REQUEST', probed.error, { status: 400 });
      const patch: Record<string, unknown> = probePatch(probed);
      if (probed.origins) patch.lastProbeOrigins = serializeOriginProbes(probed.origins);
      if (kind === 'dex') {
        patch.lastTest = probed.health;
        patch.lastTestAt = probed.probe.probedAt;
        patch.lastTestDetail = probed.probe.detail;
      }
      const saved = await saveMetadata(auth.supabase, auth.userId, kind, id, adapter, patch);
      if ('error' in saved && saved.error) return err('UNAVAILABLE', String(saved.error), { status: saved.status || 503 });
      writeMemoryEvent(auth.userId, 'probe', `${kind} ${probed.health}: ${String(patch.lastProbeDetail).slice(0, 180)}`);
      return ok({ resource: 'resource' in saved ? saved.resource : current, probe: probed.probe, origins: probed.origins || [], health: probed.health, adapter });
    }

    if (action === 'pick') {
      if (kind !== 'load-balancing') return err('BAD_REQUEST', 'Origin pick is only on the load balancing desk.', { status: 400 });
      const picked = pickPoolOrigin(current.metadata);
      if ('error' in picked) return err('BAD_REQUEST', picked.error, { status: 400 });
      const patch = {
        lastPickOrigin: picked.origin,
        lastPickIndex: String(picked.index),
        lastPickLabel: picked.labeled,
        lastPickAt: nowIso(),
      };
      const saved = await saveMetadata(auth.supabase, auth.userId, kind, id, adapter, patch);
      if ('error' in saved && saved.error) return err('UNAVAILABLE', String(saved.error), { status: saved.status || 503 });
      writeMemoryEvent(auth.userId, 'pick', `In-process pick ${picked.origin}`);
      return ok({ resource: 'resource' in saved ? saved.resource : current, pick: picked, adapter });
    }

    return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
  } catch {
    return err('UNAVAILABLE', 'The desk change was not saved.', { status: 503 });
  }
}

async function deskDelete(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const url = new URL(req.url);
  const id = String(url.searchParams.get('id') || '');
  const kind = String(url.searchParams.get('kind') || '');
  if (!id || !isNetworkDeskKind(kind)) return err('BAD_REQUEST', 'Record id and kind are required.', { status: 400 });
  const listed = await listRows(auth.supabase, auth.userId, kind);
  if (listed.adapter === 'catalog') {
    const result = await deleteCatalogResource(auth.supabase, auth.userId, id);
    if ('error' in result && result.error) return err('UNAVAILABLE', result.error, { status: result.status || 503 });
    return ok({ deleted: true, adapter: listed.adapter });
  }
  const before = storeFor(auth.userId).resources.length;
  storeFor(auth.userId).resources = storeFor(auth.userId).resources.filter((row) => !(row.id === id && row.kind === kind));
  if (storeFor(auth.userId).resources.length === before) return err('NOT_FOUND', 'That record is not on this desk.', { status: 404 });
  writeMemoryEvent(auth.userId, 'delete', 'Deleted record');
  return ok({ deleted: true, adapter: listed.adapter });
}

const handlers = withDeskEvents('portal.catalog', {
  GET: deskGet,
  POST: deskPost,
  DELETE: deskDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
