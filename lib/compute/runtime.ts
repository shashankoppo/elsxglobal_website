/**
 * In-process compute fallback for durable objects and workflows.
 * State lives in cloud_catalog_state for the signed-in account.
 * There is no isolate fleet, browser fleet, or CloudShell on this deployment.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { asRecord, asText } from '@/lib/catalog/names';
import { nextRevision } from '@/lib/sync/crdt';
import {
  describeStep,
  parseWorkflowDefinition,
  WORKFLOW_MAX_TOTAL_SLEEP_MS,
  type WorkflowStep,
} from '@/lib/compute/workflow-steps';

type Client = SupabaseClient;

export const STATE_KEY_MAX = 80;
export const STATE_VALUE_MAX = 4000;
export const STATE_KEYS_MAX = 100;
export const WORKFLOW_LAST_KEY = 'wf:last';

export type RuntimeFail = { error: string; status: 400 | 403 | 404 | 503 };
export type StateEntry = {
  key: string;
  value: string;
  updated_at: string | null;
};

const RESOURCE_SELECT = 'id, kind, name, status, environment, metadata, revision, created_at, updated_at';

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function sanitizeStateKey(raw: unknown): string | null {
  const key = asText(raw, STATE_KEY_MAX);
  if (!key) return null;
  if (!/^[A-Za-z0-9:._-]+$/.test(key)) return null;
  return key;
}

export function sanitizeStateValue(raw: unknown): string {
  return asText(raw, STATE_VALUE_MAX);
}

type ResourceRow = {
  id: string;
  kind: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
  revision: number;
  created_at?: string;
  updated_at?: string;
};

async function loadResource(
  supabase: Client,
  userId: string,
  id: string,
  kind: string,
): Promise<{ resource: ResourceRow } | RuntimeFail> {
  if (!isUuid(id)) return { error: 'Record id is required.', status: 400 };
  const { data, error } = await supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('id', id)
    .eq('user_id', userId)
    .eq('kind', kind)
    .maybeSingle();
  if (error) return { error: 'The record could not be loaded.', status: 503 };
  if (!data) return { error: 'That record is not on this desk.', status: 404 };
  return {
    resource: {
      id: String(data.id),
      kind: String(data.kind),
      name: String(data.name),
      status: String(data.status || 'recorded'),
      environment: data.environment ? String(data.environment) : null,
      metadata: asRecord(data.metadata),
      revision: Number(data.revision) || 1,
      created_at: data.created_at ? String(data.created_at) : undefined,
      updated_at: data.updated_at ? String(data.updated_at) : undefined,
    },
  };
}

async function writeEvent(
  supabase: Client,
  userId: string,
  resourceId: string,
  kind: string,
  action: string,
  outcome: string,
  detail: string,
) {
  await supabase.from('cloud_catalog_events').insert({
    user_id: userId,
    resource_id: resourceId,
    kind,
    action,
    outcome,
    detail: detail.slice(0, 300),
  });
}

async function listState(
  supabase: Client,
  userId: string,
  resourceId: string,
): Promise<{ entries: StateEntry[] } | RuntimeFail> {
  const { data, error } = await supabase
    .from('cloud_catalog_state')
    .select('state_key, state_value, updated_at')
    .eq('user_id', userId)
    .eq('resource_id', resourceId)
    .order('state_key', { ascending: true })
    .limit(STATE_KEYS_MAX + 5);
  if (error) return { error: 'Stored keys could not be loaded.', status: 503 };
  const entries = (data || [])
    .map((row) => ({
      key: String(row.state_key || ''),
      value: row.state_value == null ? '' : String(row.state_value),
      updated_at: row.updated_at ? String(row.updated_at) : null,
    }))
    .filter((row) => row.key && row.key !== WORKFLOW_LAST_KEY);
  return { entries };
}

export async function listDurableObjectState(
  supabase: Client,
  userId: string,
  resourceId: string,
): Promise<{ resource: ResourceRow; entries: StateEntry[] } | RuntimeFail> {
  const loaded = await loadResource(supabase, userId, resourceId, 'durable-objects');
  if ('error' in loaded) return loaded;
  const listed = await listState(supabase, userId, loaded.resource.id);
  if ('error' in listed) return listed;
  return { resource: loaded.resource, entries: listed.entries };
}

export async function getDurableObjectValue(
  supabase: Client,
  userId: string,
  resourceId: string,
  rawKey: unknown,
): Promise<{ resource: ResourceRow; key: string; value: string | null } | RuntimeFail> {
  const key = sanitizeStateKey(rawKey);
  if (!key) return { error: 'A key of letters, numbers, or :._- is required.', status: 400 };
  const loaded = await loadResource(supabase, userId, resourceId, 'durable-objects');
  if ('error' in loaded) return loaded;
  const { data, error } = await supabase
    .from('cloud_catalog_state')
    .select('state_value')
    .eq('user_id', userId)
    .eq('resource_id', loaded.resource.id)
    .eq('state_key', key)
    .maybeSingle();
  if (error) return { error: 'The stored value could not be loaded.', status: 503 };
  return { resource: loaded.resource, key, value: data ? String(data.state_value ?? '') : null };
}

export async function putDurableObjectValue(
  supabase: Client,
  userId: string,
  resourceId: string,
  rawKey: unknown,
  rawValue: unknown,
): Promise<{ resource: ResourceRow; key: string; value: string } | RuntimeFail> {
  const key = sanitizeStateKey(rawKey);
  if (!key) return { error: 'A key of letters, numbers, or :._- is required.', status: 400 };
  const value = sanitizeStateValue(rawValue);
  const loaded = await loadResource(supabase, userId, resourceId, 'durable-objects');
  if ('error' in loaded) return loaded;
  if (loaded.resource.status === 'disabled') {
    return { error: 'This object class is disabled.', status: 403 };
  }
  const listed = await listState(supabase, userId, loaded.resource.id);
  if ('error' in listed) return listed;
  const existing = listed.entries.some((entry) => entry.key === key);
  if (!existing && listed.entries.length >= STATE_KEYS_MAX) {
    return { error: `This class may store at most ${STATE_KEYS_MAX} keys.`, status: 400 };
  }
  const revision = nextRevision(loaded.resource.revision);
  const { error } = await supabase.from('cloud_catalog_state').upsert(
    {
      user_id: userId,
      resource_id: loaded.resource.id,
      state_key: key,
      state_value: value,
      revision,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'resource_id,state_key' },
  );
  if (error) return { error: 'The value was not stored.', status: 503 };
  await supabase
    .from('cloud_catalog_resources')
    .update({
      revision,
      actor_id: userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', loaded.resource.id)
    .eq('user_id', userId);
  await writeEvent(supabase, userId, loaded.resource.id, 'durable-objects', 'state.put', 'stored', key);
  return { resource: { ...loaded.resource, revision }, key, value };
}

export async function deleteDurableObjectValue(
  supabase: Client,
  userId: string,
  resourceId: string,
  rawKey: unknown,
): Promise<{ resource: ResourceRow; key: string; deleted: boolean } | RuntimeFail> {
  const key = sanitizeStateKey(rawKey);
  if (!key) return { error: 'A key of letters, numbers, or :._- is required.', status: 400 };
  const loaded = await loadResource(supabase, userId, resourceId, 'durable-objects');
  if ('error' in loaded) return loaded;
  if (loaded.resource.status === 'disabled') {
    return { error: 'This object class is disabled.', status: 403 };
  }
  const { error } = await supabase
    .from('cloud_catalog_state')
    .delete()
    .eq('user_id', userId)
    .eq('resource_id', loaded.resource.id)
    .eq('state_key', key);
  if (error) return { error: 'The key was not deleted.', status: 503 };
  await writeEvent(supabase, userId, loaded.resource.id, 'durable-objects', 'state.delete', 'deleted', key);
  return { resource: loaded.resource, key, deleted: true };
}

function parseAlarmAt(raw: string): number | null {
  const value = raw.trim();
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export async function checkDurableObjectAlarms(
  supabase: Client,
  userId: string,
  resourceId: string,
): Promise<
  | {
      resource: ResourceRow;
      alarmAt: string | null;
      due: boolean;
      reason: string;
    }
  | RuntimeFail
> {
  const listed = await listDurableObjectState(supabase, userId, resourceId);
  if ('error' in listed) return listed;
  const alarm = listed.entries.find((entry) => entry.key === 'alarm' || entry.key === 'alarmAt');
  const alarmAt = alarm?.value?.trim() || null;
  if (!alarmAt) {
    return { resource: listed.resource, alarmAt: null, due: false, reason: 'No alarm time is stored on this class.' };
  }
  const parsed = parseAlarmAt(alarmAt);
  if (parsed == null) {
    return {
      resource: listed.resource,
      alarmAt,
      due: false,
      reason: 'The stored alarm note is not a date this desk can compare.',
    };
  }
  const due = parsed <= Date.now();
  const reason = due ? 'Stored alarm time is in the past.' : 'Stored alarm time is still in the future.';
  await writeEvent(supabase, userId, listed.resource.id, 'durable-objects', 'alarm.check', due ? 'due' : 'pending', reason);
  return { resource: listed.resource, alarmAt, due, reason };
}

async function findClassByName(
  supabase: Client,
  userId: string,
  className: string,
): Promise<{ resource: ResourceRow } | RuntimeFail> {
  const name = asText(className, 63).toLowerCase();
  if (!name) return { error: 'A durable object class name is required.', status: 400 };
  const { data, error } = await supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('user_id', userId)
    .eq('kind', 'durable-objects')
    .eq('name', name)
    .maybeSingle();
  if (error) return { error: 'The object class could not be loaded.', status: 503 };
  if (!data) return { error: `No durable object class named ${name} is on this account.`, status: 404 };
  return {
    resource: {
      id: String(data.id),
      kind: String(data.kind),
      name: String(data.name),
      status: String(data.status || 'recorded'),
      environment: data.environment ? String(data.environment) : null,
      metadata: asRecord(data.metadata),
      revision: Number(data.revision) || 1,
    },
  };
}

export type WorkflowStepResult = {
  op: string;
  detail: string;
  ok: boolean;
  output: string;
};

export type WorkflowRunResult = {
  resource: ResourceRow;
  status: 'succeeded' | 'failed';
  steps: WorkflowStepResult[];
  output: string;
};

async function runStep(
  supabase: Client,
  userId: string,
  step: WorkflowStep,
  sleepBudget: { remaining: number },
): Promise<WorkflowStepResult> {
  const detail = describeStep(step);
  if (step.op === 'echo') {
    return { op: step.op, detail, ok: true, output: step.text || '' };
  }
  if (step.op === 'sleep') {
    const wait = Math.min(step.ms || 0, sleepBudget.remaining);
    sleepBudget.remaining -= wait;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    return { op: step.op, detail, ok: true, output: `waited ${wait}ms` };
  }
  const found = await findClassByName(supabase, userId, step.className || '');
  if ('error' in found) return { op: step.op, detail, ok: false, output: found.error };
  if (step.op === 'do.get') {
    const got = await getDurableObjectValue(supabase, userId, found.resource.id, step.key);
    if ('error' in got) return { op: step.op, detail, ok: false, output: got.error };
    if (got.value == null) return { op: step.op, detail, ok: false, output: 'Key is empty.' };
    return { op: step.op, detail, ok: true, output: got.value };
  }
  if (step.op === 'do.put') {
    const put = await putDurableObjectValue(supabase, userId, found.resource.id, step.key, step.value || '');
    if ('error' in put) return { op: step.op, detail, ok: false, output: put.error };
    return { op: step.op, detail, ok: true, output: put.value };
  }
  const removed = await deleteDurableObjectValue(supabase, userId, found.resource.id, step.key);
  if ('error' in removed) return { op: step.op, detail, ok: false, output: removed.error };
  return { op: step.op, detail, ok: true, output: 'deleted' };
}

export async function runWorkflow(
  supabase: Client,
  userId: string,
  resourceId: string,
): Promise<WorkflowRunResult | RuntimeFail> {
  const loaded = await loadResource(supabase, userId, resourceId, 'workflows');
  if ('error' in loaded) return loaded;
  if (loaded.resource.status === 'disabled') {
    return { error: 'This workflow is disabled.', status: 403 };
  }
  const parsed = parseWorkflowDefinition(loaded.resource.metadata.definition);
  if (!parsed.ok) return { error: parsed.error, status: 400 };

  const sleepBudget = { remaining: WORKFLOW_MAX_TOTAL_SLEEP_MS };
  const steps: WorkflowStepResult[] = [];
  for (const step of parsed.steps) {
    const result = await runStep(supabase, userId, step, sleepBudget);
    steps.push(result);
    if (!result.ok) break;
  }
  const failed = steps.find((step) => !step.ok);
  const status: 'succeeded' | 'failed' = failed ? 'failed' : 'succeeded';
  const output = steps.map((step) => `${step.ok ? 'ok' : 'fail'} ${step.detail}: ${step.output}`).join('\n');
  const last = {
    status,
    output,
    steps,
    ranAt: new Date().toISOString(),
  };
  const revision = nextRevision(loaded.resource.revision);
  await supabase.from('cloud_catalog_state').upsert(
    {
      user_id: userId,
      resource_id: loaded.resource.id,
      state_key: WORKFLOW_LAST_KEY,
      state_value: JSON.stringify(last).slice(0, STATE_VALUE_MAX),
      revision,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'resource_id,state_key' },
  );
  const metadata = {
    ...loaded.resource.metadata,
    lastRunStatus: status,
    lastRunOutput: output.slice(0, 1500),
    lastRunAt: last.ranAt,
    lastRunSteps: steps.length,
  };
  await supabase
    .from('cloud_catalog_resources')
    .update({
      metadata,
      revision,
      actor_id: userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', loaded.resource.id)
    .eq('user_id', userId);
  await writeEvent(
    supabase,
    userId,
    loaded.resource.id,
    'workflows',
    'workflow.run',
    status,
    failed ? failed.output : `${steps.length} steps completed`,
  );
  return {
    resource: { ...loaded.resource, metadata, revision },
    status,
    steps,
    output,
  };
}

export async function readWorkflowLastRun(
  supabase: Client,
  userId: string,
  resourceId: string,
): Promise<{ resource: ResourceRow; last: Record<string, unknown> | null } | RuntimeFail> {
  const loaded = await loadResource(supabase, userId, resourceId, 'workflows');
  if ('error' in loaded) return loaded;
  const { data, error } = await supabase
    .from('cloud_catalog_state')
    .select('state_value')
    .eq('user_id', userId)
    .eq('resource_id', loaded.resource.id)
    .eq('state_key', WORKFLOW_LAST_KEY)
    .maybeSingle();
  if (error) return { error: 'The last run could not be loaded.', status: 503 };
  if (!data?.state_value) return { resource: loaded.resource, last: null };
  try {
    const parsed = JSON.parse(String(data.state_value)) as unknown;
    return { resource: loaded.resource, last: asRecord(parsed) };
  } catch {
    return { resource: loaded.resource, last: { output: String(data.state_value) } };
  }
}

export function computeCapabilities() {
  return {
    durableObjects: 'in-process-kv',
    workflows: 'in-process-steps',
    browserRun: 'unavailable',
    sandboxes: 'unavailable',
    isolateFleet: false,
    browserFleet: false,
    cloudShell: false,
  };
}
