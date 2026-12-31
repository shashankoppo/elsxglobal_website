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
import { loadWorkerMeters } from '@/lib/workers/meters';
import {
  MAX_LOG_LINES,
  backendCopy,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  logsCopy,
  meterCopy,
  probeWorkerd,
  runtimeStatusLabel,
  sanitizeRoutePattern,
  sanitizeScript,
  sanitizeWorkerName,
  utf8Bytes,
  type InventoryStatus,
  type RuntimeProbe,
} from '@/lib/workers/inventory';
import {
  parseWorkerEnv,
  publicWorkerEnv,
  removeWorkerEnv,
  sanitizeWorkerHostname,
  upsertWorkerEnv,
} from '@/lib/workers/vars';

export interface WorkerBinding {
  type: string;
  name: string;
  resource: string;
}

export interface Worker {
  id: string;
  name: string;
  route: string;
  inventoryStatus: InventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  script: string;
  scriptBytes: number;
  runtimeStored: string;
  memoryLimitMb: number;
  cpuLimitMs: number;
  createdAt: string;
  updatedAt: string;
  requests24h: number | null;
  latencyMs: number | null;
  errorRate: number | null;
  customHostname: string | null;
  variables: ReturnType<typeof publicWorkerEnv>;
}

type WorkerRow = {
  id: string;
  tenant_id?: string | null;
  name: string;
  route_pattern?: string | null;
  script_code?: string | null;
  runtime?: string | null;
  memory_limit_mb?: number | null;
  cpu_limit_ms?: number | null;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  env_vars?: unknown;
  custom_hostname?: string | null;
};

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

const WORKER_SELECT =
  'id, tenant_id, name, route_pattern, script_code, runtime, memory_limit_mb, cpu_limit_ms, status, created_at, updated_at';
const WORKER_SELECT_RUNTIME = `${WORKER_SELECT}, env_vars, custom_hostname`;

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That worker name is already recorded.';
  return 'The worker record was not saved.';
}

function mapWorker(row: WorkerRow, probe: RuntimeProbe, includeScript: boolean): Worker {
  const status = inventoryStatus(row.status);
  const script = String(row.script_code || '');
  return {
    id: row.id,
    name: row.name,
    route: String(row.route_pattern || ''),
    inventoryStatus: status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(probe, status),
    script: includeScript ? script : '',
    scriptBytes: utf8Bytes(script),
    runtimeStored: String(row.runtime || 'v8_isolate'),
    memoryLimitMb: Number(row.memory_limit_mb || 128),
    cpuLimitMs: Number(row.cpu_limit_ms || 50),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
    requests24h: null,
    latencyMs: null,
    errorRate: null,
    customHostname: row.custom_hostname ? String(row.custom_hostname) : null,
    variables: publicWorkerEnv(parseWorkerEnv(row.env_vars)),
  };
}

async function ownedWorker(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  key: string,
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  let query = supabase.from('cloud_workers').select(WORKER_SELECT_RUNTIME).in('tenant_id', ids);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const first = await query.maybeSingle();
  if (!first.error) return { data: (first.data as WorkerRow | null) || null, error: first.error };
  let fallback = supabase.from('cloud_workers').select(WORKER_SELECT).in('tenant_id', ids);
  fallback = isUuid(key) ? fallback.eq('id', key) : fallback.eq('name', key);
  const second = await fallback.maybeSingle();
  return { data: (second.data as WorkerRow | null) || null, error: second.error };
}

function intentFor(
  userId: string,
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
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_developer'] },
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
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions,
) {
  const result = await processActionIntent(intentFor(userId, verb, resourceUri, parameters, options?.intentId), {
    confirmationToken: options?.confirmationToken,
    stepUpAuthToken: options?.stepUpAuthToken,
  });
  if (result.status !== 'executed') {
    return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  }
  return { result };
}

async function ownedLogs(
  supabase: ReturnType<typeof createServerClient>,
  workerIds: string[],
) {
  if (workerIds.length === 0) return [];
  const { data, error } = await supabase
    .from('cloud_worker_logs')
    .select('id, worker_id, timestamp, level, method, path, status_code, duration_ms, message')
    .in('worker_id', workerIds)
    .order('timestamp', { ascending: false })
    .limit(MAX_LOG_LINES);
  if (error) return [];
  return (data || []).map((row) => ({
    id: row.id,
    workerId: row.worker_id,
    timestamp: row.timestamp || '',
    level: row.level || 'info',
    method: row.method || '',
    path: row.path || '',
    statusCode: row.status_code ?? null,
    durationMs: row.duration_ms ?? null,
    message: row.message || '',
  }));
}

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to view workers.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'workers');
    if (unpaid) return unpaid;
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

    const { searchParams } = new URL(req.url);
    const workerKey = searchParams.get('id') || searchParams.get('worker') || searchParams.get('name') || searchParams.get('workerId');
    const logsOnly = searchParams.get('logs');
    const probe = await probeWorkerd();
    const backend = backendCopy(probe);

    if (logsOnly) {
      let workerIds: string[] = [];
      if (workerKey) {
        const { data, error } = await ownedWorker(supabase, ownerIds, workerKey);
        if (error) return err('PERSIST_FAILED', 'Worker logs could not be read.', { status: 503 });
        if (!data) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
        workerIds = [data.id];
      } else {
        const { data, error } = await supabase.from('cloud_workers').select('id').in('tenant_id', ownerIds);
        if (error) return err('PERSIST_FAILED', 'Worker logs could not be read.', { status: 503 });
        workerIds = (data || []).map((row) => row.id);
      }
      const logs = await ownedLogs(supabase, workerIds);
      const meters = await loadWorkerMeters(supabase, workerIds);
      return ok({
        logs,
        logsMeta: logsCopy(logs.length > 0),
        backend,
        meters: meterCopy(meters.totals),
      });
    }

    if (workerKey) {
      const { data, error } = await ownedWorker(supabase, ownerIds, workerKey);
      if (error) return err('PERSIST_FAILED', 'The worker could not be read.', { status: 503 });
      if (!data) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
      const logs = await ownedLogs(supabase, [data.id]);
      const meters = await loadWorkerMeters(supabase, [data.id]);
      const worker = mapWorker(data, probe, true);
      const meter = meters.byId.get(data.id);
      return ok({
        worker: meter ? { ...worker, ...meter } : worker,
        logs,
        logsMeta: logsCopy(logs.length > 0),
        backend,
        meters: meterCopy(meters.totals),
      });
    }

    const { data, error } = await supabase
      .from('cloud_workers')
      .select(WORKER_SELECT)
      .in('tenant_id', ownerIds)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Workers could not be loaded.', { status: 503 });

    const mapped = ((data || []) as WorkerRow[]).map((row) => mapWorker(row, probe, false));
    const meters = await loadWorkerMeters(
      supabase,
      mapped.map((row) => row.id),
    );
    const workers = mapped.map((row) => {
      const meter = meters.byId.get(row.id);
      return meter ? { ...row, ...meter } : row;
    });
    return ok({
      workers,
      stats: {
        total: workers.length,
        recorded: workers.filter((row) => row.inventoryStatus !== 'suspended').length,
        suspended: workers.filter((row) => row.inventoryStatus === 'suspended').length,
      },
      backend,
      meters: meterCopy(meters.totals),
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'Workers could not be loaded.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsedBody = await req.json().catch(() => null);
    if (!parsedBody || typeof parsedBody !== 'object') {
      return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    }
    const body = parsedBody as Record<string, unknown>;
    const action = String(body.action || 'deploy_worker');
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage workers.', { status: 401 });

    if (body.intent) {
      return err(
        'BAD_REQUEST',
        'Submit worker actions on this endpoint. Actor identity is taken from the signed-in session.',
        { status: 400 },
      );
    }

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, action, { category: 'edge_compute' });
    if (blocked) return blocked;

    const options = (body.options || {}) as GatewayOptions;
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
    if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
    const tenantId = created.ownerId;
    const probe = await probeWorkerd();
    const backend = backendCopy(probe);
    const nested = body.worker && typeof body.worker === 'object' ? (body.worker as Record<string, unknown>) : {};

    if (action === 'deploy_worker' || action === 'create_worker' || action === 'update_worker') {
      const name = sanitizeWorkerName(String(nested.name || body.name || ''));
      if (!name) {
        return err('BAD_REQUEST', 'Worker name must be 2–63 characters of letters, numbers, or hyphen.', { status: 400 });
      }
      const route = sanitizeRoutePattern(nested.route || nested.routes || body.route || body.routes, name);
      if (!route) {
        return err('BAD_REQUEST', 'Route must be 240 characters or fewer and cannot contain spaces.', { status: 400 });
      }
      const script = sanitizeScript(nested.scriptCode || nested.script || nested.code || body.script || body.code);
      if (script === null) {
        return err('BAD_REQUEST', 'Script must be text up to 256 KB.', { status: 400 });
      }

      const { data: existing } = await supabase
        .from('cloud_workers')
        .select(WORKER_SELECT)
        .in('tenant_id', ownerIds)
        .eq('name', name)
        .maybeSingle();
      if (existing && !(await callerMayOperateCloudOwner(supabase, user.id, String(existing.tenant_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to change this worker.', { status: 403 });
      }

      if (action === 'create_worker' && existing) {
        return err('CONFLICT', 'That worker name is already on this account.', { status: 409 });
      }
      if (action === 'update_worker' && !existing) {
        return err('NOT_FOUND', 'Worker not found.', { status: 404 });
      }

      const gate = await gatewayOrContinue(
        user.id,
        'deploy_worker',
        `compute://workers/${name}`,
        { name, route, scriptBytes: utf8Bytes(script) },
        options,
      );
      if (gate.pending) return gate.pending;

      const now = new Date().toISOString();
      if (existing) {
        const { data: updated, error: updateError } = await supabase
          .from('cloud_workers')
          .update({
            route_pattern: route,
            script_code: script,
            updated_at: now,
          })
          .eq('id', existing.id)
          .eq('tenant_id', String(existing.tenant_id || tenantId))
          .select(WORKER_SELECT)
          .single();
        if (updateError || !updated) return err('PERSIST_FAILED', persistMessage(updateError?.code), { status: 503 });
        return ok({
          status: 'executed',
          worker: mapWorker(updated as WorkerRow, probe, true),
          backend,
          meters: meterCopy(),
          notice: 'Source saved to inventory. This is not a finished global rollout.',
          gateway: gate.result,
        });
      }

      const { data: inserted, error: insertError } = await supabase
        .from('cloud_workers')
        .insert({
          tenant_id: tenantId,
          name,
          route_pattern: route,
          script_code: script,
          runtime: 'v8_isolate',
          status: 'running',
          updated_at: now,
        })
        .select(WORKER_SELECT)
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }
      return ok({
        status: 'executed',
        worker: mapWorker(inserted as WorkerRow, probe, true),
        backend,
        meters: meterCopy(),
        notice: 'Worker inventory saved. Runtime execution is not confirmed.',
        gateway: gate.result,
      });
    }

    if (action === 'suspend_worker' || action === 'resume_worker') {
      const key = String(nested.id || nested.name || body.id || body.name || '');
      if (!key) return err('BAD_REQUEST', 'Worker id or name is required.', { status: 400 });
      const { data: existing, error: readError } = await ownedWorker(supabase, ownerIds, key);
      if (readError) return err('PERSIST_FAILED', 'The worker could not be read.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String(existing.tenant_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to change this worker.', { status: 403 });
      }

      const verb = action === 'resume_worker' ? 'resume_worker' : 'suspend_worker';
      const gate = await gatewayOrContinue(
        user.id,
        verb,
        `compute://workers/${existing.name}`,
        { id: existing.id, action: verb },
        options,
      );
      if (gate.pending) return gate.pending;

      const nextStatus = action === 'resume_worker' ? 'running' : 'suspended';
      const { data: updated, error: updateError } = await supabase
        .from('cloud_workers')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', existing.id)
        .eq('tenant_id', String(existing.tenant_id || user.id))
        .select(WORKER_SELECT)
        .single();
      if (updateError || !updated) return err('PERSIST_FAILED', 'The worker status was not saved.', { status: 503 });
      return ok({
        status: 'executed',
        worker: mapWorker(updated as WorkerRow, probe, true),
        backend,
        notice:
          action === 'resume_worker'
            ? 'Inventory marked recorded. Isolate runtime is still not confirmed.'
            : 'Inventory marked suspended. Runtime stop is pending until an isolate process is attached.',
        gateway: gate.result,
      });
    }

    if (action === 'save_variable' || action === 'delete_variable' || action === 'save_hostname' || action === 'save_route') {
      const key = String(nested.id || nested.name || body.id || body.name || '');
      if (!key) return err('BAD_REQUEST', 'Worker id or name is required.', { status: 400 });
      const { data: existing, error: readError } = await ownedWorker(supabase, ownerIds, key);
      if (readError) return err('PERSIST_FAILED', 'The worker could not be read.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String(existing.tenant_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to change this worker.', { status: 403 });
      }

      const verb = action === 'delete_variable' ? 'delete' : 'update';
      const gate = await gatewayOrContinue(
        user.id,
        verb,
        `compute://workers/${existing.name}/${action}`,
        { id: existing.id, action },
        options,
      );
      if (gate.pending) return gate.pending;

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (action === 'save_route') {
        const route = sanitizeRoutePattern(body.route || nested.route, existing.name);
        if (!route) return err('BAD_REQUEST', 'Route must be 240 characters or fewer and cannot contain spaces.', { status: 400 });
        patch.route_pattern = route;
      }
      if (action === 'save_hostname') {
        const hostname = sanitizeWorkerHostname(body.hostname ?? nested.hostname);
        if (hostname === undefined) return err('BAD_REQUEST', 'Custom hostname must be a domain name without a path.', { status: 400 });
        patch.custom_hostname = hostname;
      }
      if (action === 'save_variable' || action === 'delete_variable') {
        const current = parseWorkerEnv(existing.env_vars);
        const next =
          action === 'save_variable'
            ? upsertWorkerEnv(current, { key: body.key, value: body.value, secret: body.secret })
            : removeWorkerEnv(current, body.key);
        if (!next.ok) return err('BAD_REQUEST', next.error, { status: 400 });
        patch.env_vars = next.env;
      }

      const { data: updated, error: updateError } = await supabase
        .from('cloud_workers')
        .update(patch)
        .eq('id', existing.id)
        .eq('tenant_id', String(existing.tenant_id || user.id))
        .select(WORKER_SELECT_RUNTIME)
        .single();
      if (updateError || !updated) {
        return err(
          'PERSIST_FAILED',
          'Worker routes, hostnames, and variables need the additive runtime columns on this deployment.',
          { status: 503 },
        );
      }
      return ok({
        status: 'executed',
        worker: mapWorker(updated as WorkerRow, probe, true),
        backend,
        message:
          action === 'save_route'
            ? 'Route saved on this worker record. Invoke still answers at /w/<name>/ on this deployment.'
            : action === 'save_hostname'
              ? 'Hostname stored as inventory. Public DNS still follows nameserver delegation.'
              : action === 'delete_variable'
                ? 'Variable removed.'
                : 'Variable saved. Secret values are not listed after save.',
        gateway: gate.result,
      });
    }

    if (action === 'delete_worker') {
      const key = String(nested.id || nested.name || body.id || body.name || '');
      if (!key) return err('BAD_REQUEST', 'Worker id or name is required.', { status: 400 });
      const { data: existing, error: readError } = await ownedWorker(supabase, ownerIds, key);
      if (readError) return err('PERSIST_FAILED', 'The worker could not be read.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String(existing.tenant_id || user.id)))) {
        return err('FORBIDDEN', 'Operator seat required to delete this worker.', { status: 403 });
      }

      const gate = await gatewayOrContinue(
        user.id,
        'delete_worker',
        `compute://workers/${existing.name}`,
        { id: existing.id },
        options,
      );
      if (gate.pending) return gate.pending;

      const { error: deleteError } = await supabase
        .from('cloud_workers')
        .delete()
        .eq('id', existing.id)
        .eq('tenant_id', String(existing.tenant_id || user.id));
      if (deleteError) return err('PERSIST_FAILED', 'The worker record was not deleted.', { status: 503 });
      return ok({
        status: 'executed',
        message: 'Worker inventory deleted.',
        gateway: gate.result,
      });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The worker request could not be completed.', { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const key = String(searchParams.get('id') || searchParams.get('name') || body.id || body.name || '');
    if (!key) return err('BAD_REQUEST', 'Worker id or name is required.', { status: 400 });

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a worker.', { status: 401 });

    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const { data: existing, error: readError } = await ownedWorker(supabase, ownerIds, key);
    if (readError) return err('PERSIST_FAILED', 'The worker could not be read.', { status: 503 });
    if (!existing) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
    if (!(await callerMayOperateCloudOwner(supabase, user.id, String(existing.tenant_id || user.id)))) {
      return err('FORBIDDEN', 'Operator seat required to delete this worker.', { status: 403 });
    }

    const options = (body.options || {}) as GatewayOptions;
    const gate = await gatewayOrContinue(
      user.id,
      'delete_worker',
      `compute://workers/${existing.name}`,
      { id: existing.id },
      options,
    );
    if (gate.pending) return gate.pending;

    const { error: deleteError } = await supabase
      .from('cloud_workers')
      .delete()
      .eq('id', existing.id)
      .eq('tenant_id', String(existing.tenant_id || user.id));
    if (deleteError) return err('PERSIST_FAILED', 'The worker record was not deleted.', { status: 503 });
    return ok({ status: 'executed', message: 'Worker inventory deleted.', gateway: gate.result });
  } catch {
    return err('INTERNAL_ERROR', 'The worker could not be deleted.', { status: 500 });
  }
}
