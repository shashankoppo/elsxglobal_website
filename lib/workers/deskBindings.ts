/** Session API helpers for worker bindings and trigger records. */

import { NextRequest } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
} from '@/lib/portal/cloudDeskAccess';
import { isUuid } from '@/lib/workers/inventory';
import {
  bindingsInvokeCopy,
  isBindingUuid,
  mapBindingRow,
  runtimeBindingMap,
  sanitizeBindingName,
  sanitizeBindingResource,
  sanitizeBindingType,
  type AttachableResource,
  type StoredWorkerBinding,
} from '@/lib/workers/bindings';
import {
  httpTriggerPath,
  implicitHttpTrigger,
  mapTriggerRow,
  sanitizeCronExpression,
  sanitizeTriggerName,
  sanitizeTriggerType,
  triggerFallbackName,
  triggerScheduleCopy,
  type StoredWorkerTrigger,
} from '@/lib/workers/triggers';
import { runWorkerTriggerNow } from '@/lib/workers/cron';

export const BINDING_ACTIONS = new Set([
  'bind_worker',
  'unbind_worker',
  'create_trigger',
  'update_trigger',
  'set_trigger_enabled',
  'run_trigger',
  'delete_trigger',
]);

const TRIGGER_SELECT =
  'id, worker_id, trigger_type, trigger_name, schedule_or_resource, status, created_at, updated_at, enabled, last_fired_at, last_status_code, last_error';
const TRIGGER_SELECT_FALLBACK = 'id, worker_id, trigger_type, trigger_name, schedule_or_resource, status, created_at';

type WorkerKeyRow = { id: string; tenant_id?: string | null; name: string };

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

async function ownedWorker(
  supabase: ReturnType<typeof createServerClient>,
  ownerIds: string[],
  key: string,
) {
  let query = supabase.from('cloud_workers').select('id, tenant_id, name').in('tenant_id', ownerIds);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const { data, error } = await query.maybeSingle();
  return { data: (data as WorkerKeyRow | null) || null, error };
}

async function ownedWorkerIds(
  supabase: ReturnType<typeof createServerClient>,
  ownerIds: string[],
) {
  const { data, error } = await supabase.from('cloud_workers').select('id').in('tenant_id', ownerIds);
  if (error) return { ids: [] as string[], error };
  return { ids: (data || []).map((row) => String(row.id)), error: null };
}

function persistFailed(tableMissing: boolean, fallback: string) {
  if (tableMissing) {
    return err('PERSIST_FAILED', 'Worker bindings store is not available on this deployment.', { status: 503 });
  }
  return err('PERSIST_FAILED', fallback, { status: 503 });
}

function missingRelation(code?: string, message?: string) {
  return code === '42P01' || /does not exist/i.test(String(message || ''));
}

async function listAttachable(
  supabase: ReturnType<typeof createServerClient>,
  ownerIds: string[],
): Promise<AttachableResource[]> {
  const [kv, queues, secrets] = await Promise.all([
    supabase.from('cloud_kv_namespaces').select('id, name').in('user_id', ownerIds).order('name'),
    supabase.from('cloud_queues').select('id, name').in('user_id', ownerIds).order('name'),
    supabase
      .from('cloud_catalog_resources')
      .select('id, name')
      .in('user_id', ownerIds)
      .eq('kind', 'secrets')
      .order('name'),
  ]);
  const rows: AttachableResource[] = [];
  for (const row of kv.data || []) {
    rows.push({ id: String(row.id), name: String(row.name || ''), kind: 'kv_namespace' });
  }
  for (const row of queues.data || []) {
    rows.push({ id: String(row.id), name: String(row.name || ''), kind: 'queue' });
  }
  for (const row of secrets.data || []) {
    rows.push({ id: String(row.id), name: String(row.name || ''), kind: 'secret' });
  }
  return rows.filter((row) => row.id && row.name);
}

async function resolveTarget(
  supabase: ReturnType<typeof createServerClient>,
  ownerIds: string[],
  type: 'kv_namespace' | 'queue' | 'secret',
  resource: string,
): Promise<{ stored: string; name: string } | null> {
  if (type === 'kv_namespace') {
    let query = supabase.from('cloud_kv_namespaces').select('id, name').in('user_id', ownerIds);
    query = isBindingUuid(resource) ? query.eq('id', resource) : query.eq('name', resource);
    const { data } = await query.maybeSingle();
    if (!data) return null;
    return { stored: String(data.id), name: String(data.name || resource) };
  }
  if (type === 'queue') {
    let query = supabase.from('cloud_queues').select('id, name').in('user_id', ownerIds);
    query = isBindingUuid(resource) ? query.eq('id', resource) : query.eq('name', resource);
    const { data } = await query.maybeSingle();
    if (!data) return null;
    return { stored: String(data.id), name: String(data.name || resource) };
  }
  let query = supabase
    .from('cloud_catalog_resources')
    .select('id, name')
    .in('user_id', ownerIds)
    .eq('kind', 'secrets');
  query = isBindingUuid(resource) ? query.eq('id', resource) : query.eq('name', resource);
  const { data } = await query.maybeSingle();
  if (!data) return null;
  return { stored: String(data.name || resource), name: String(data.name || resource) };
}

async function loadBindings(
  supabase: ReturnType<typeof createServerClient>,
  workerIds: string[],
) {
  if (workerIds.length === 0) return { rows: [] as StoredWorkerBinding[], error: null as { code?: string; message?: string } | null };
  const { data, error } = await supabase
    .from('cloud_worker_bindings')
    .select('id, worker_id, binding_type, binding_name, target_resource, created_at')
    .in('worker_id', workerIds)
    .order('created_at', { ascending: false });
  if (error) return { rows: [], error };
  return { rows: (data || []).map((row) => mapBindingRow(row)), error: null };
}

async function loadTriggers(
  supabase: ReturnType<typeof createServerClient>,
  workerIds: string[],
) {
  if (workerIds.length === 0) return { rows: [] as StoredWorkerTrigger[], error: null as { code?: string; message?: string } | null };
  const primary = await supabase
    .from('cloud_worker_triggers')
    .select(TRIGGER_SELECT)
    .in('worker_id', workerIds)
    .order('created_at', { ascending: false });
  const loaded = primary.error
    ? await supabase
        .from('cloud_worker_triggers')
        .select(TRIGGER_SELECT_FALLBACK)
        .in('worker_id', workerIds)
        .order('created_at', { ascending: false })
    : primary;
  if (loaded.error) return { rows: [], error: loaded.error };
  return { rows: (loaded.data || []).map((row) => mapTriggerRow(row)), error: null };
}

function withImplicitHttp(worker: WorkerKeyRow | null, rows: StoredWorkerTrigger[]): StoredWorkerTrigger[] {
  if (!worker) return rows;
  if (rows.some((row) => row.type === 'http')) return rows;
  return [implicitHttpTrigger(worker.id, worker.name), ...rows];
}

async function persistTrigger(
  supabase: ReturnType<typeof createServerClient>,
  payload: Record<string, unknown>,
) {
  const primary = await supabase
    .from('cloud_worker_triggers')
    .upsert(payload, { onConflict: 'worker_id,trigger_name' })
    .select(TRIGGER_SELECT)
    .single();
  if (!primary.error && primary.data) return primary;
  return supabase
    .from('cloud_worker_triggers')
    .upsert(
      {
        worker_id: payload.worker_id,
        trigger_type: payload.trigger_type,
        trigger_name: payload.trigger_name,
        schedule_or_resource: payload.schedule_or_resource,
        status: payload.status,
      },
      { onConflict: 'worker_id,trigger_name' },
    )
    .select(TRIGGER_SELECT_FALLBACK)
    .single();
}

async function requireDeskUser(req: NextRequest) {
  const { supabase, user } = await sessionUser(req);
  if (!user) {
    return { ok: false as const, response: err('UNAUTHORIZED', 'Sign in to view workers.', { status: 401 }) };
  }
  const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
  const unpaid = await blockIfUnentitledApp(supabase, user, 'workers');
  if (unpaid) return { ok: false as const, response: unpaid };
  const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
  return { ok: true as const, supabase, user, ownerIds };
}

export async function handleWorkersBindingsGet(req: NextRequest) {
  try {
    const session = await requireDeskUser(req);
    if (!session.ok) return session.response;
    const { supabase, ownerIds } = session;
    const { searchParams } = new URL(req.url);
    const workerKey = searchParams.get('id') || searchParams.get('worker') || searchParams.get('name') || searchParams.get('workerId');
    const wantAttachable = searchParams.get('attachable') === '1' || searchParams.get('bindings') === '1';

    let workerIds: string[] = [];
    let worker: WorkerKeyRow | null = null;
    if (workerKey) {
      const found = await ownedWorker(supabase, ownerIds, workerKey);
      if (found.error) return persistFailed(false, 'The worker could not be read.');
      if (!found.data) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
      worker = found.data;
      workerIds = [found.data.id];
    } else {
      const listed = await ownedWorkerIds(supabase, ownerIds);
      if (listed.error) return persistFailed(false, 'Workers could not be loaded.');
      workerIds = listed.ids;
    }

    const [bindings, triggers, attachable] = await Promise.all([
      searchParams.get('triggers') === '1' && searchParams.get('bindings') !== '1'
        ? Promise.resolve({ rows: [] as StoredWorkerBinding[], error: null })
        : loadBindings(supabase, workerIds),
      searchParams.get('bindings') === '1' && searchParams.get('triggers') !== '1'
        ? Promise.resolve({ rows: [], error: null })
        : loadTriggers(supabase, workerIds),
      wantAttachable ? listAttachable(supabase, ownerIds) : Promise.resolve([] as AttachableResource[]),
    ]);

    if (bindings.error) return persistFailed(missingRelation(bindings.error.code, bindings.error.message), 'Worker bindings could not be read.');
    if (triggers.error) return persistFailed(missingRelation(triggers.error.code, triggers.error.message), 'Worker triggers could not be read.');

    const named = wantAttachable ? attachable : await listAttachable(supabase, ownerIds);
    const namedBindings = bindings.rows.map((row) => {
      const match = named.find((item) => item.id === row.resource || item.name === row.resource);
      return { ...row, resourceName: match?.name || row.resource };
    });
    const namedTriggers = withImplicitHttp(worker, triggers.rows).map((row) => {
      if (row.type !== 'queue') return { ...row, resourceName: row.scheduleOrResource };
      const match = named.find((item) => item.kind === 'queue' && (item.id === row.scheduleOrResource || item.name === row.scheduleOrResource));
      return { ...row, resourceName: match?.name || row.scheduleOrResource };
    });

    return ok({
      worker: worker ? { id: worker.id, name: worker.name } : null,
      bindings: namedBindings,
      triggers: namedTriggers,
      attachable: wantAttachable ? named : [],
      runtimeBindings: runtimeBindingMap(namedBindings),
      bindingsRuntime: bindingsInvokeCopy(),
      triggersRuntime: triggerScheduleCopy(),
    });
  } catch {
    return err('INTERNAL_ERROR', 'Worker bindings could not be loaded.', { status: 500 });
  }
}

export async function handleWorkersBindingsPost(req: NextRequest) {
  try {
    const parsedBody = await req.json().catch(() => null);
    if (!parsedBody || typeof parsedBody !== 'object') {
      return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    }
    const body = parsedBody as Record<string, unknown>;
    const action = String(body.action || '');
    const session = await requireDeskUser(req);
    if (!session.ok) return session.response;
    const { supabase, user, ownerIds } = session;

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

    const key = String(body.workerId || body.id || body.name || body.worker || '');
    if (!key) return err('BAD_REQUEST', 'Worker id or name is required.', { status: 400 });
    const found = await ownedWorker(supabase, ownerIds, key);
    if (found.error) return persistFailed(false, 'The worker could not be read.');
    if (!found.data) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
    if (!(await callerMayOperateCloudOwner(supabase, user.id, String(found.data.tenant_id || user.id)))) {
      return err('FORBIDDEN', 'Operator seat required to change this worker.', { status: 403 });
    }

    if (action === 'bind_worker') {
      const type = sanitizeBindingType(body.type || body.bindingType);
      const name = sanitizeBindingName(body.bindingName || body.binding || body.varName);
      const resource = sanitizeBindingResource(body.resource || body.target || body.targetResource);
      if (!type) return err('BAD_REQUEST', 'Binding type must be KV namespace, queue, or secret.', { status: 400 });
      if (!name) return err('BAD_REQUEST', 'Binding name must be a letter or underscore, then letters, numbers, or underscore.', { status: 400 });
      if (!resource) return err('BAD_REQUEST', 'Choose a KV namespace, queue, or secret name on this account.', { status: 400 });
      const target = await resolveTarget(supabase, ownerIds, type, resource);
      if (!target) {
        return err('NOT_FOUND', 'That KV namespace, queue, or secret is not on this account.', { status: 404 });
      }

      const { data, error } = await supabase
        .from('cloud_worker_bindings')
        .upsert(
          {
            worker_id: found.data.id,
            binding_type: type,
            binding_name: name,
            target_resource: target.stored,
          },
          { onConflict: 'worker_id,binding_name' },
        )
        .select('id, worker_id, binding_type, binding_name, target_resource, created_at')
        .single();
      if (error || !data) {
        return persistFailed(missingRelation(error?.code, error?.message), 'The binding was not saved.');
      }
      const binding = mapBindingRow(data);
      return ok({
        status: 'executed',
        binding: { ...binding, resourceName: target.name },
        bindingsRuntime: bindingsInvokeCopy(),
        notice: `Binding ${name} stored on ${found.data.name}. Invoke does not inject it yet.`,
      });
    }

    if (action === 'unbind_worker') {
      const bindingId = String(body.bindingId || body.binding || '');
      const name = sanitizeBindingName(body.bindingName || body.varName);
      if (!bindingId && !name) return err('BAD_REQUEST', 'Binding id or name is required.', { status: 400 });
      let query = supabase.from('cloud_worker_bindings').delete().eq('worker_id', found.data.id);
      query = bindingId && isUuid(bindingId) ? query.eq('id', bindingId) : query.eq('binding_name', name || '');
      const { error } = await query;
      if (error) return persistFailed(missingRelation(error.code, error.message), 'The binding was not removed.');
      return ok({
        status: 'executed',
        notice: 'Binding removed from the worker record.',
        bindingsRuntime: bindingsInvokeCopy(),
      });
    }

    if (action === 'create_trigger' || action === 'update_trigger') {
      const type = sanitizeTriggerType(body.type || body.triggerType);
      if (!type) return err('BAD_REQUEST', 'Trigger type must be cron, HTTP, or queue.', { status: 400 });
      let scheduleOrResource = '';
      if (type === 'cron') {
        const cron = sanitizeCronExpression(body.cron || body.schedule || body.expression);
        if (!cron) {
          return err('BAD_REQUEST', 'Cron must be a 5- or 6-field expression such as 0 * * * *.', { status: 400 });
        }
        scheduleOrResource = cron;
      } else if (type === 'http') {
        scheduleOrResource = httpTriggerPath(found.data.name);
      } else {
        const resource = sanitizeBindingResource(body.resource || body.queue || body.queueName);
        if (!resource) return err('BAD_REQUEST', 'Choose a queue on this account.', { status: 400 });
        const target = await resolveTarget(supabase, ownerIds, 'queue', resource);
        if (!target) return err('NOT_FOUND', 'That queue is not on this account.', { status: 404 });
        scheduleOrResource = target.stored;
      }
      const name = sanitizeTriggerName(body.triggerName || body.trigger, triggerFallbackName(type, scheduleOrResource));
      if (!name) return err('BAD_REQUEST', 'Trigger name must be letters, numbers, dot, underscore, or hyphen.', { status: 400 });
      const enabled = body.enabled === false || body.enabled === 'false' ? false : true;

      if (action === 'update_trigger') {
        const triggerId = String(body.triggerId || body.id || '');
        if (!triggerId || !isUuid(triggerId)) return err('BAD_REQUEST', 'Trigger id must be a UUID.', { status: 400 });
        const updated = await supabase
          .from('cloud_worker_triggers')
          .update({
            trigger_type: type,
            trigger_name: name,
            schedule_or_resource: scheduleOrResource,
            enabled,
            updated_at: new Date().toISOString(),
          })
          .eq('id', triggerId)
          .eq('worker_id', found.data.id)
          .select(TRIGGER_SELECT)
          .maybeSingle();
        const fallback = updated.error
          ? await supabase
              .from('cloud_worker_triggers')
              .update({
                trigger_type: type,
                trigger_name: name,
                schedule_or_resource: scheduleOrResource,
              })
              .eq('id', triggerId)
              .eq('worker_id', found.data.id)
              .select(TRIGGER_SELECT_FALLBACK)
              .maybeSingle()
          : updated;
        if (fallback.error) {
          return persistFailed(missingRelation(fallback.error.code, fallback.error.message), 'The trigger was not updated.');
        }
        if (!fallback.data) return err('NOT_FOUND', 'Trigger not found.', { status: 404 });
        return ok({
          status: 'executed',
          trigger: mapTriggerRow(fallback.data),
          triggersRuntime: triggerScheduleCopy(),
          notice: `Trigger ${name} updated on this worker.`,
        });
      }

      const { data, error } = await persistTrigger(supabase, {
        worker_id: found.data.id,
        trigger_type: type,
        trigger_name: name,
        schedule_or_resource: scheduleOrResource,
        status: 'stored_not_scheduled',
        enabled,
        updated_at: new Date().toISOString(),
      });
      if (error || !data) {
        return persistFailed(missingRelation(error?.code, error?.message), 'The trigger was not saved.');
      }
      const notice =
        type === 'cron'
          ? `Cron trigger ${name} scheduled on this deployment.`
          : type === 'http'
            ? `HTTP trigger ${name} stored for /w/${found.data.name}/ on this deployment.`
            : `Queue trigger ${name} stored, not consumed.`;
      return ok({
        status: 'executed',
        trigger: mapTriggerRow(data),
        triggersRuntime: triggerScheduleCopy(),
        notice,
      });
    }

    if (action === 'set_trigger_enabled') {
      const enabled = !(body.enabled === false || body.enabled === 'false' || body.enabled === 0);
      const triggerId = String(body.triggerId || body.id || '');
      const type = sanitizeTriggerType(body.type || body.triggerType);
      if (triggerId && isUuid(triggerId)) {
        const updated = await supabase
          .from('cloud_worker_triggers')
          .update({ enabled, updated_at: new Date().toISOString() })
          .eq('id', triggerId)
          .eq('worker_id', found.data.id)
          .select(TRIGGER_SELECT)
          .maybeSingle();
        if (updated.error) {
          return persistFailed(missingRelation(updated.error.code, updated.error.message), 'The trigger state was not saved.');
        }
        if (!updated.data) return err('NOT_FOUND', 'Trigger not found.', { status: 404 });
        return ok({
          status: 'executed',
          trigger: mapTriggerRow(updated.data),
          triggersRuntime: triggerScheduleCopy(),
          notice: enabled ? 'Trigger enabled.' : 'Trigger disabled.',
        });
      }
      if (type === 'http') {
        const { data, error } = await persistTrigger(supabase, {
          worker_id: found.data.id,
          trigger_type: 'http',
          trigger_name: 'http',
          schedule_or_resource: httpTriggerPath(found.data.name),
          status: 'stored_not_scheduled',
          enabled,
          updated_at: new Date().toISOString(),
        });
        if (error || !data) {
          return persistFailed(missingRelation(error?.code, error?.message), 'The HTTP trigger state was not saved.');
        }
        return ok({
          status: 'executed',
          trigger: mapTriggerRow(data),
          triggersRuntime: triggerScheduleCopy(),
          notice: enabled
            ? `HTTP trigger enabled. Public requests answer at /w/${found.data.name}/.`
            : `HTTP trigger disabled. Public /w/${found.data.name}/ requests are refused. Cron can still fire.`,
        });
      }
      return err('BAD_REQUEST', 'Trigger id must be a UUID.', { status: 400 });
    }

    if (action === 'run_trigger') {
      const triggerId = String(body.triggerId || body.trigger || '');
      let trigger: StoredWorkerTrigger | null = null;
      if (triggerId && isUuid(triggerId)) {
        const loaded = await loadTriggers(supabase, [found.data.id]);
        if (loaded.error) return persistFailed(missingRelation(loaded.error.code, loaded.error.message), 'Worker triggers could not be read.');
        trigger = loaded.rows.find((row) => row.id === triggerId) || null;
        if (!trigger) return err('NOT_FOUND', 'Trigger not found.', { status: 404 });
      } else if (sanitizeTriggerType(body.type || body.triggerType) === 'http') {
        const loaded = await loadTriggers(supabase, [found.data.id]);
        trigger = loaded.rows.find((row) => row.type === 'http') || implicitHttpTrigger(found.data.id, found.data.name);
      } else {
        return err('BAD_REQUEST', 'Trigger id must be a UUID.', { status: 400 });
      }
      if (trigger.type === 'queue') {
        return err('BAD_REQUEST', 'Queue consumers are not attached on this deployment.', { status: 400 });
      }
      const invoked = await runWorkerTriggerNow({
        triggerId: trigger.id,
        workerId: found.data.id,
        workerName: found.data.name,
        type: trigger.type,
        scheduleOrResource: trigger.scheduleOrResource,
      });
      if (invoked.status === 0) {
        return err('INVOKE_FAILED', invoked.error || 'The invoke URL could not be reached.', { status: 503 });
      }
      return ok({
        status: 'executed',
        invokeStatus: invoked.status,
        invokeOk: invoked.ok,
        triggersRuntime: triggerScheduleCopy(),
        notice: invoked.ok
          ? `Invoked /w/${found.data.name}/ on this deployment (${invoked.status}).`
          : `Invoke of /w/${found.data.name}/ returned ${invoked.status}.`,
      });
    }

    if (action === 'delete_trigger') {
      const triggerId = String(body.triggerId || body.trigger || '');
      const name = sanitizeTriggerName(body.triggerName, '');
      if (!triggerId && !name) return err('BAD_REQUEST', 'Trigger id or name is required.', { status: 400 });
      let query = supabase.from('cloud_worker_triggers').delete().eq('worker_id', found.data.id);
      query = triggerId && isUuid(triggerId) ? query.eq('id', triggerId) : query.eq('trigger_name', name || '');
      const { error } = await query;
      if (error) return persistFailed(missingRelation(error.code, error.message), 'The trigger was not removed.');
      return ok({
        status: 'executed',
        notice: 'Trigger record removed.',
        triggersRuntime: triggerScheduleCopy(),
      });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The worker binding request could not be completed.', { status: 500 });
  }
}

export async function handleWorkersBindingsDelete(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const bindingId = String(searchParams.get('binding') || body.bindingId || '');
    const triggerId = String(searchParams.get('trigger') || body.triggerId || '');
    const workerKey = String(searchParams.get('id') || searchParams.get('workerId') || body.workerId || body.id || '');
    if (!workerKey) return err('BAD_REQUEST', 'Worker id or name is required.', { status: 400 });
    if (!bindingId && !triggerId) return err('BAD_REQUEST', 'Binding or trigger id is required.', { status: 400 });

    const session = await requireDeskUser(req);
    if (!session.ok) return session.response;
    const { supabase, user, ownerIds } = session;
    const found = await ownedWorker(supabase, ownerIds, workerKey);
    if (found.error) return persistFailed(false, 'The worker could not be read.');
    if (!found.data) return err('NOT_FOUND', 'Worker not found.', { status: 404 });
    if (!(await callerMayOperateCloudOwner(supabase, user.id, String(found.data.tenant_id || user.id)))) {
      return err('FORBIDDEN', 'Operator seat required to change this worker.', { status: 403 });
    }

    if (bindingId) {
      if (!isUuid(bindingId)) return err('BAD_REQUEST', 'Binding id must be a UUID.', { status: 400 });
      const { error } = await supabase
        .from('cloud_worker_bindings')
        .delete()
        .eq('id', bindingId)
        .eq('worker_id', found.data.id);
      if (error) return persistFailed(missingRelation(error.code, error.message), 'The binding was not removed.');
      return ok({ status: 'executed', notice: 'Binding removed from the worker record.' });
    }

    if (!isUuid(triggerId)) return err('BAD_REQUEST', 'Trigger id must be a UUID.', { status: 400 });
    const { error } = await supabase
      .from('cloud_worker_triggers')
      .delete()
      .eq('id', triggerId)
      .eq('worker_id', found.data.id);
    if (error) return persistFailed(missingRelation(error.code, error.message), 'The trigger was not removed.');
    return ok({ status: 'executed', notice: 'Trigger record removed.' });
  } catch {
    return err('INTERNAL_ERROR', 'The worker binding could not be deleted.', { status: 500 });
  }
}

/**
 * Load stored bindings for a worker id. Invoke injects this env map.
 * Secret values are not returned — only the stored secret name.
 */
export async function loadWorkerRuntimeBindings(
  supabase: ReturnType<typeof createServerClient>,
  workerId: string,
) {
  const loaded = await loadBindings(supabase, [workerId]);
  return {
    bindings: loaded.rows,
    env: runtimeBindingMap(loaded.rows),
    injectedAtInvoke: true,
  };
}
