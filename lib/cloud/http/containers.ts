export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  MAX_WORKLOAD_ROWS,
  ORCHESTRATOR_ABSENT,
  WORKLOAD_TABLE,
  backendCopy,
  catalogPlans,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  logsCopy,
  meterCopy,
  planTier,
  probeOrchestrator,
  resolveContainersPlan,
  runtimeStatusLabel,
  sanitizeContainerPort,
  sanitizeDisplayName,
  sanitizeImageRef,
  sanitizeNamespaceName,
  sanitizeRequestedReplicas,
  sanitizeWorkloadName,
  workloadsCopy,
  type OrchestratorProbe,
} from '@/lib/containers/inventory';

export interface ContainerWorkload {
  id: string;
  name: string;
  image: string;
  requestedReplicas: number | null;
  containerPort: number | null;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  createdAt: string;
  observedReplicas: null;
  availableReplicas: null;
}

export interface ContainerNamespace {
  id: string;
  name: string;
  displayName: string;
  namespace: string;
  plan: string;
  planId: string;
  inventoryStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  cluster: null;
  region: null;
  cpuUsed: null;
  memUsed: null;
  pods: null;
  createdAt: string;
}

type NamespaceRow = {
  id: string;
  user_id?: string | null;
  name?: string | null;
  namespace?: string | null;
  display_name?: string | null;
  plan?: string | null;
  status?: string | null;
  created_at?: string | null;
};

type WorkloadDbRow = {
  id: string;
  name: string;
  image?: string | null;
  requested_replicas?: number | null;
  container_port?: number | null;
  created_at?: string | null;
};

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

const NS_SELECT = 'id, user_id, name, namespace, display_name, plan, status, created_at';
const WL_SELECT = 'id, user_id, name, image, requested_replicas, container_port, created_at';

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function persistMessage(code?: string, kind: 'namespace' | 'workload' = 'namespace') {
  if (code === '23505') return `That ${kind} name is already recorded.`;
  return `The ${kind} record was not saved. No cluster was started.`;
}

function mapNamespace(row: NamespaceRow, probe: OrchestratorProbe): ContainerNamespace {
  const plan = resolveContainersPlan(row.plan);
  const status = inventoryStatus(row.status);
  const slug = String(row.namespace || row.name || '');
  return {
    id: String(row.id),
    name: slug,
    displayName: String(row.display_name || slug),
    namespace: slug,
    plan: plan ? planTier(plan) : String(row.plan || 'starter'),
    planId: plan?.id || 'containers-starter',
    inventoryStatus: status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(probe),
    cluster: null,
    region: null,
    cpuUsed: null,
    memUsed: null,
    pods: null,
    createdAt: String(row.created_at || ''),
  };
}

function mapWorkload(row: WorkloadDbRow, probe: OrchestratorProbe): ContainerWorkload {
  const replicas = Number(row.requested_replicas);
  const port = Number(row.container_port);
  return {
    id: String(row.id),
    name: String(row.name || ''),
    image: String(row.image || ''),
    requestedReplicas: Number.isFinite(replicas) && replicas > 0 ? replicas : null,
    containerPort: Number.isFinite(port) && port > 0 ? port : null,
    inventoryStatusLabel: 'Inventory recorded',
    runtimeStatusLabel: runtimeStatusLabel(probe),
    createdAt: String(row.created_at || ''),
    observedReplicas: null,
    availableReplicas: null,
  };
}

async function ownedNamespace(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  key: string,
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  if (isUuid(key)) {
    const { data, error } = await supabase
      .from('cloud_containers')
      .select(NS_SELECT)
      .in('user_id', ids)
      .eq('id', key)
      .maybeSingle();
    return { data: (data as NamespaceRow | null) || null, error };
  }
  const slug = sanitizeNamespaceName(key);
  if (!slug) return { data: null, error: null };
  const { data, error } = await supabase
    .from('cloud_containers')
    .select(NS_SELECT)
    .in('user_id', ids)
    .eq('namespace', slug)
    .maybeSingle();
  if (data || error) return { data: (data as NamespaceRow | null) || null, error };
  const named = await supabase
    .from('cloud_containers')
    .select(NS_SELECT)
    .in('user_id', ids)
    .eq('name', slug)
    .maybeSingle();
  return { data: (named.data as NamespaceRow | null) || null, error: named.error };
}

async function loadWorkloads(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  namespaceId: string,
): Promise<{ tableAvailable: boolean; rows: WorkloadDbRow[] }> {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  const { data, error } = await supabase
    .from(WORKLOAD_TABLE)
    .select(WL_SELECT)
    .in('user_id', ids)
    .eq('namespace_id', namespaceId)
    .order('created_at', { ascending: false })
    .limit(MAX_WORKLOAD_ROWS);
  if (error) return { tableAvailable: false, rows: [] };
  return { tableAvailable: true, rows: (data || []) as WorkloadDbRow[] };
}

function intentFor(
  userId: string,
  tenantId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  intentId?: string,
): ActionIntent {
  const safeId =
    intentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)
      ? intentId
      : crypto.randomUUID();
  return {
    intentId: safeId,
    actor: { id: userId, type: 'user', tenantId, roles: ['tenant_developer'] },
    targetService: 'compute',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${safeId}`,
    createdAt: new Date().toISOString(),
  };
}

async function gatewayOrContinue(
  userId: string,
  tenantId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions,
) {
  const result = await processActionIntent(intentFor(userId, tenantId, verb, resourceUri, parameters, options?.intentId), {
    confirmationToken: options?.confirmationToken,
    stepUpAuthToken: options?.stepUpAuthToken,
  });
  if (result.status !== 'executed') {
    return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  }
  return { result };
}

function listPayload(rows: NamespaceRow[], probe: OrchestratorProbe) {
  const namespaces = rows.map((row) => mapNamespace(row, probe));
  return {
    namespaces,
    stats: {
      totalNamespaces: namespaces.length,
      orchestrator: probe.configured ? (probe.reachable ? 'configured' : 'unreachable') : 'not_configured',
      pods: null,
      cpuUsed: null,
      memUsed: null,
      observedReplicas: null,
    },
    catalog: { plans: catalogPlans() },
    backend: backendCopy(probe),
    orchestrator: { ...ORCHESTRATOR_ABSENT, ...probe, fleet: false },
    meters: meterCopy(),
    honesty:
      'This desk is account inventory. It does not provide ECS, GKE, or Cloud Run parity, live replica counts, or container logs.',
  };
}

function runtimeUnavailable(action: string) {
  return err(
    'ORCHESTRATOR_NOT_CONFIGURED',
    `A container orchestrator is not attached. Nothing was ${action}.`,
    { status: 503 },
  );
}

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to read container namespaces.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'containers');
    if (unpaid) return unpaid;
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

    const probe = await probeOrchestrator();
    const { searchParams } = new URL(req.url);
    const namespaceKey =
      searchParams.get('id') || searchParams.get('namespaceId') || searchParams.get('namespace');
    const action = String(searchParams.get('action') || '').toLowerCase();

    const { data, error } = await supabase
      .from('cloud_containers')
      .select(NS_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Namespaces could not be read.', { status: 503 });

    const rows = (data || []) as NamespaceRow[];
    const payload = listPayload(rows, probe);

    if (action === 'logs') {
      return ok({
        ...payload,
        logs: [],
        logsStatus: logsCopy(),
      });
    }

    if (namespaceKey) {
      const match = rows.find(
        (row) => row.id === namespaceKey || row.namespace === namespaceKey || row.name === namespaceKey,
      );
      if (!match) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });
      const workloads = await loadWorkloads(supabase, ownerIds, match.id);
      return ok({
        ...payload,
        namespace: mapNamespace(match, probe),
        workloads: workloads.rows.map((row) => mapWorkload(row, probe)),
        workloadsStatus: workloadsCopy(workloads.tableAvailable, workloads.rows.length),
        logsStatus: logsCopy(),
      });
    }

    return ok(payload);
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    const body = parsed as Record<string, unknown>;
    const action = String(
      body.action || (body.displayName || body.name || body.namespace ? 'create_namespace' : ''),
    ).toLowerCase();
    const options = (body.options || {}) as GatewayOptions;

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to change a namespace.', { status: 401 });
    if (body.intent) {
      return err('BAD_REQUEST', 'Submit container actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
    if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
    const tenantId = created.ownerId;

    if (
      action === 'scale' ||
      action === 'restart' ||
      action === 'logs' ||
      action === 'apply' ||
      action === 'exec'
    ) {
      return runtimeUnavailable(
        action === 'scale' ? 'scaled' : action === 'restart' ? 'restarted' : action === 'logs' ? 'tailed' : 'applied',
      );
    }

    if (action === 'create_namespace' || action === 'create') {
      const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockIfUnpaidCreate(user, 'create_namespace', { category: 'containers' });
      if (blocked) return blocked;

      const displayName = sanitizeDisplayName(body.displayName || body.name || body.namespace);
      if (!displayName) return err('BAD_REQUEST', 'Display name must be 2–80 characters.', { status: 400 });
      const slug = sanitizeNamespaceName(body.namespace || body.name || displayName);
      if (!slug) {
        return err('BAD_REQUEST', 'Namespace name must be 2–63 characters of letters, numbers, or hyphens.', {
          status: 400,
        });
      }
      const plan = resolveContainersPlan(body.plan || body.planId);
      if (!plan) return err('BAD_REQUEST', 'Choose a containers starter or pro plan.', { status: 400 });

      const { data: existing } = await ownedNamespace(supabase, tenantId, slug);
      if (existing) return err('CONFLICT', 'That namespace name is already on this account.', { status: 409 });

      const gateway = await gatewayOrContinue(
        user.id,
        tenantId,
        'create',
        `compute://containers/namespaces/${slug}`,
        { name: slug, displayName, plan: planTier(plan) },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { data: inserted, error: insertError } = await supabase
        .from('cloud_containers')
        .insert({
          user_id: tenantId,
          tenant_id: tenantId,
          namespace: slug,
          name: slug,
          display_name: displayName,
          plan: planTier(plan),
          status: 'provisioning',
        })
        .select(NS_SELECT)
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }

      const probe = await probeOrchestrator();
      return ok({
        status: 'executed',
        namespace: mapNamespace(inserted as NamespaceRow, probe),
        message: 'The namespace name was recorded. No cluster is attached.',
        gateway: gateway.result,
        orchestrator: { ...ORCHESTRATOR_ABSENT, ...probe, fleet: false },
      });
    }

    if (action === 'create_workload') {
      const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockIfUnpaidCreate(user, 'create_workload', { category: 'containers' });
      if (blocked) return blocked;

      const namespaceKey = String(body.namespaceId || body.id || body.namespace || '');
      if (!namespaceKey) return err('BAD_REQUEST', 'Namespace ID is required.', { status: 400 });
      const { data: namespace, error: nsError } = await ownedNamespace(supabase, ownerIds, namespaceKey);
      if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
      if (!namespace) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String((namespace as { user_id?: string }).user_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to add a workload.', { status: 403 });
      }

      const name = sanitizeWorkloadName(body.workloadName || body.name);
      if (!name) {
        return err('BAD_REQUEST', 'Workload name must be 2–63 characters of letters, numbers, or hyphens.', {
          status: 400,
        });
      }
      const image = sanitizeImageRef(body.image);
      if (!image) return err('BAD_REQUEST', 'Image ref must be a registry path without spaces.', { status: 400 });
      const requestedReplicas = sanitizeRequestedReplicas(body.requestedReplicas ?? body.replicas);
      if (requestedReplicas === null) {
        return err('BAD_REQUEST', 'Requested replicas must be a whole number between 1 and 20.', { status: 400 });
      }
      const containerPort = sanitizeContainerPort(body.containerPort ?? body.port);
      if (containerPort === null) {
        return err('BAD_REQUEST', 'Container port must be a whole number between 1 and 65535.', { status: 400 });
      }

      const gateway = await gatewayOrContinue(
        user.id,
        tenantId,
        'create',
        `compute://containers/namespaces/${namespace.id}/workloads/${name}`,
        { namespaceId: namespace.id, name, image },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { data: inserted, error: insertError } = await supabase
        .from(WORKLOAD_TABLE)
        .insert({
          user_id: String((namespace as { user_id?: string }).user_id || user.id),
          namespace_id: namespace.id,
          name,
          image,
          requested_replicas: requestedReplicas ?? null,
          container_port: containerPort ?? null,
          status: 'recorded',
        })
        .select(WL_SELECT)
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code, 'workload'), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }

      const probe = await probeOrchestrator();
      return ok({
        status: 'executed',
        workload: mapWorkload(inserted as WorkloadDbRow, probe),
        message: 'The workload name was recorded. No pod was scheduled.',
        gateway: gateway.result,
      });
    }

    if (action === 'delete_workload') {
      const id = String(body.workloadId || body.id || '');
      if (!id || !isUuid(id)) return err('BAD_REQUEST', 'Workload ID is required for deletion.', { status: 400 });
      const { data: existing, error: readError } = await supabase
        .from(WORKLOAD_TABLE)
        .select('id, user_id, namespace_id')
        .in('user_id', ownerIds)
        .eq('id', id)
        .maybeSingle();
      if (readError) return err('PERSIST_FAILED', 'The workload could not be read.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Workload not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String(existing.user_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to delete this workload.', { status: 403 });
      }

      const gateway = await gatewayOrContinue(
        user.id,
        tenantId,
        'delete',
        `compute://containers/workloads/${existing.id}`,
        { workloadId: existing.id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { error } = await supabase.from(WORKLOAD_TABLE).delete().eq('id', existing.id).eq('user_id', String(existing.user_id || user.id));
      if (error) return err('PERSIST_FAILED', 'The workload record was not deleted.', { status: 503 });
      return ok({
        status: 'executed',
        message: 'Workload record deleted. No cluster was attached.',
        gateway: gateway.result,
      });
    }

    if (action === 'delete' || action === 'delete_namespace') {
      const id = String(body.namespaceId || body.id || body.name || body.namespace || '');
      if (!id) return err('BAD_REQUEST', 'Namespace ID is required for deletion.', { status: 400 });
      const { data: existing, error: readError } = await ownedNamespace(supabase, ownerIds, id);
      if (readError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
      if (!existing) return ok({ status: 'executed', message: 'Namespace record already deleted.' });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String((existing as { user_id?: string }).user_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to delete this namespace.', { status: 403 });
      }

      const gateway = await gatewayOrContinue(
        user.id,
        tenantId,
        'delete',
        `compute://containers/namespaces/${existing.id}`,
        { namespaceId: existing.id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { error } = await supabase.from('cloud_containers').delete().eq('id', existing.id).eq('user_id', String((existing as { user_id?: string }).user_id || user.id));
      if (error) return err('PERSIST_FAILED', 'The namespace record was not deleted.', { status: 503 });
      return ok({
        status: 'executed',
        message: 'Namespace record deleted. No cluster was attached.',
        gateway: gateway.result,
      });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action || 'none'}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function PUT() {
  return runtimeUnavailable('scaled');
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(
      searchParams.get('id') ||
        searchParams.get('namespace') ||
        body.id ||
        body.namespaceId ||
        body.namespace ||
        '',
    );
    if (!id) return err('BAD_REQUEST', 'Namespace ID or name is required.', { status: 400 });
    const fake = new NextRequest(req.url, {
      method: 'POST',
      headers: (() => { const h = new Headers(req.headers); h.set('Content-Type', 'application/json'); return h; })(),
      body: JSON.stringify({ action: 'delete_namespace', id, options: body.options }),
    });
    return POST(fake);
  } catch {
    return err('INTERNAL_ERROR', 'The namespace could not be deleted.', { status: 500 });
  }
}
