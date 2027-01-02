export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { blockUnpaidCloudCreate } from '@/lib/billing/entitlement';
import type { PlanCategory } from '@/lib/platform/plan-registry';
import { err, ok } from '@/lib/core/api-response';
import { inventoryKinds } from '@/lib/portal/service-catalog';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import {
  createCatalogResource,
  deleteCatalogResource,
  executeCatalogAction,
  listAllCatalogResources,
  listCatalogResources,
} from '@/lib/catalog/runtime';
import { sanitizeGatewayPolicy, sanitizeGatewaySetting } from '@/lib/gateway/desk';

const KINDS = new Set(inventoryKinds());

async function catalogDeskChannel(req: Request): Promise<string | null> {
  try {
    if (req.method === 'DELETE') {
      const id = String(new URL(req.url).searchParams.get('id') || '');
      if (!id) return null;
      const auth = await requireAuth();
      if (!auth.ok) return null;
      const { data } = await auth.supabase
        .from('cloud_catalog_resources')
        .select('kind')
        .eq('id', id)
        .eq('user_id', auth.userId)
        .maybeSingle();
      const kind = String(data?.kind || '');
      return kind ? `desk.${kind}` : null;
    }
    const body = (await req.clone().json().catch(() => null)) as { kind?: string } | null;
    const kind = String(body?.kind || '');
    return kind ? `desk.${kind}` : null;
  } catch {
    return null;
  }
}

async function catalogGet(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const kind = String(new URL(req.url).searchParams.get('kind') || '');
  if (!kind || kind === 'all') {
    const { data, error } = await listAllCatalogResources(auth.supabase, auth.userId);
    if (error) return err('UNAVAILABLE', 'Catalog records could not be loaded.', { status: 503 });
    return ok({ resources: data || [] });
  }
  if (!KINDS.has(kind)) return err('BAD_REQUEST', 'Unknown catalog desk.', { status: 400 });
  const { data, error } = await listCatalogResources(auth.supabase, auth.userId, kind);
  if (error) return err('UNAVAILABLE', 'This desk could not be loaded.', { status: 503 });
  return ok({ resources: data || [], kind });
}

const CATALOG_KIND_CATEGORY: Record<string, PlanCategory> = {
  storage: 'object_storage',
  database: 'managed_db',
  'managed-sql': 'managed_db',
  dns: 'dns',
  kv: 'kv_store',
  workers: 'edge_compute',
  pages: 'pages',
  queues: 'queues',
  containers: 'containers',
  cdn: 'cdn',
  waf: 'waf',
  onion: 'privacy',
  ai: 'ai_services',
  analytics: 'analytics',
  tunnel: 'tunnels',
  tunnels: 'tunnels',
  gateway: 'tunnels',
};

async function catalogWriteBlocked(
  auth: { userId: string; user: { email?: string | null; role?: string } },
  kind?: string,
) {
  const category = kind ? CATALOG_KIND_CATEGORY[kind] : undefined;
  return blockUnpaidCloudCreate(
    {
      id: auth.userId,
      email: auth.user.email,
      app_metadata: { role: auth.user.role },
    },
    category ? { category } : { anyCloud: true },
  );
}

async function catalogPost(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const kind = String((body as { kind?: string }).kind || '');
  const unpaid = await catalogWriteBlocked(auth, kind);
  if (unpaid) return unpaid;
  const action = String((body as { action?: string }).action || '');
  if (action) {
    const payload = ((body as { payload?: Record<string, unknown> }).payload || body) as Record<string, unknown>;
    if (kind === 'gateway' && (action === 'settings' || action === 'rule')) {
      const key = String(payload.key || payload.stateKey || '');
      if (key === 'policyMode' || key === 'match' || key === 'actionNote') {
        const checked = sanitizeGatewaySetting(key, payload.value ?? payload.stateValue);
        if (!checked.ok) return err('BAD_REQUEST', checked.error, { status: 400 });
        payload.key = key;
        payload.value = checked.value;
      }
    }
    const result = await executeCatalogAction(auth.supabase, auth.userId, {
      kind,
      id: String((body as { id?: string }).id || ''),
      action,
      payload,
    });
    if ('error' in result && result.error) return err('BAD_REQUEST', result.error, { status: result.status || 400 });
    return ok(result);
  }
  let metadata = ((body as { metadata?: Record<string, unknown> }).metadata || {}) as Record<string, unknown>;
  if (kind === 'gateway') {
    const checked = sanitizeGatewayPolicy(metadata);
    if (!checked.ok) return err('BAD_REQUEST', checked.error, { status: 400 });
    metadata = { ...metadata, ...checked.fields };
  }
  const created = await createCatalogResource(auth.supabase, auth.userId, {
    kind,
    name: String((body as { name?: string }).name || ''),
    environment: String((body as { environment?: string }).environment || '') || null,
    metadata,
  });
  if ('error' in created && created.error) {
    return err(created.status === 409 ? 'CONFLICT' : 'BAD_REQUEST', created.error, { status: created.status || 400 });
  }
  return ok({ resource: created.resource });
}

async function catalogPatch(req: NextRequest) {
  return catalogPost(req);
}

async function catalogDelete(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const id = String(new URL(req.url).searchParams.get('id') || '');
  if (!id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
  const { data } = await auth.supabase
    .from('cloud_catalog_resources')
    .select('kind')
    .eq('id', id)
    .eq('user_id', auth.userId)
    .maybeSingle();
  const unpaid = await catalogWriteBlocked(auth, String(data?.kind || ''));
  if (unpaid) return unpaid;
  const result = await deleteCatalogResource(auth.supabase, auth.userId, id);
  if ('error' in result && result.error) return err('UNAVAILABLE', result.error, { status: result.status || 503 });
  return ok({ deleted: true });
}

const handlers = withDeskEvents(catalogDeskChannel, {
  GET: catalogGet,
  POST: catalogPost,
  PATCH: catalogPatch,
  DELETE: catalogDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
