/**
 * Catalog inventory client for durable-objects, workflows, browser-run, and sandboxes.
 * Inventory CRUD stays on /api/portal/catalog. Durable-object keys and workflow
 * step runs use /api/portal/compute-runtime. Browser and sandbox launch are unavailable.
 */

import { apiError, asList, asRecord, dataOf, text } from '@/lib/portal/desks/compute-http';

export type ComputeCatalogKind = 'durable-objects' | 'workflows' | 'browser-run' | 'sandboxes';

export type ComputeCatalogRow = {
  id: string;
  kind: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
  revision?: number;
  created_at?: string;
  updated_at?: string;
};

export type ComputeCatalogEvent = {
  id?: string;
  action?: string;
  outcome?: string;
  detail?: string;
  created_at?: string;
};

function mapRow(item: Record<string, unknown>, kind: string): ComputeCatalogRow {
  return {
    id: text(item.id),
    kind: text(item.kind, kind),
    name: text(item.name, text(item.id, 'record')),
    status: text(item.status, 'recorded'),
    environment: item.environment ? String(item.environment) : null,
    metadata: asRecord(item.metadata),
    revision: typeof item.revision === 'number' ? item.revision : undefined,
    created_at: item.created_at ? String(item.created_at) : undefined,
    updated_at: item.updated_at ? String(item.updated_at) : undefined,
  };
}

export async function listComputeCatalog(kind: ComputeCatalogKind): Promise<{
  ok: boolean;
  rows: ComputeCatalogRow[];
  error: string | null;
}> {
  const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(kind)}`, {
    cache: 'no-store',
    credentials: 'include',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, rows: [], error: apiError(json, 'This desk could not be loaded.') };
  const data = dataOf(json);
  const rows = asList(data.resources).map((item) => mapRow(item, kind));
  return { ok: true, rows, error: null };
}

export async function createComputeCatalog(
  kind: ComputeCatalogKind,
  input: { name: string; environment?: string; metadata?: Record<string, string> },
): Promise<{ ok: boolean; error: string | null }> {
  const res = await fetch('/api/portal/catalog', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind,
      name: input.name,
      environment: input.environment || null,
      metadata: input.metadata || {},
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: apiError(json, 'The record was not saved.') };
  return { ok: true, error: null };
}

export async function actionComputeCatalog(
  kind: ComputeCatalogKind,
  id: string,
  action: string,
  payload?: Record<string, unknown>,
): Promise<{ ok: boolean; error: string | null; events: ComputeCatalogEvent[]; resource: ComputeCatalogRow | null }> {
  const res = await fetch('/api/portal/catalog', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, id, action, payload: payload || {} }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: apiError(json, 'The desk action was not saved.'), events: [], resource: null };
  }
  const data = dataOf(json);
  const resource = data.resource && typeof data.resource === 'object' ? mapRow(asRecord(data.resource), kind) : null;
  const events = asList(data.events).map((item) => ({
    id: item.id ? String(item.id) : undefined,
    action: item.action ? String(item.action) : undefined,
    outcome: item.outcome ? String(item.outcome) : undefined,
    detail: item.detail ? String(item.detail) : undefined,
    created_at: item.created_at ? String(item.created_at) : undefined,
  }));
  return { ok: true, error: null, events, resource };
}

export async function deleteComputeCatalog(id: string): Promise<{ ok: boolean; error: string | null }> {
  const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: apiError(json, 'The record was not deleted.') };
  return { ok: true, error: null };
}

export function metaText(metadata: Record<string, unknown>, key: string, fallback = ''): string {
  const value = metadata[key];
  if (value == null) return fallback;
  return String(value);
}

export type DurableStateEntry = {
  key: string;
  value: string;
  updated_at: string | null;
};

export type WorkflowStepResult = {
  op: string;
  detail: string;
  ok: boolean;
  output: string;
};

async function runtimeGet(query: string): Promise<{ ok: boolean; error: string | null; data: Record<string, unknown> }> {
  const res = await fetch(`/api/portal/compute-runtime${query}`, {
    cache: 'no-store',
    credentials: 'include',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: apiError(json, 'This runtime could not be loaded.'), data: {} };
  return { ok: true, error: null, data: dataOf(json) };
}

async function runtimePost(
  action: string,
  id: string,
  payload?: Record<string, unknown>,
): Promise<{ ok: boolean; error: string | null; data: Record<string, unknown> }> {
  const res = await fetch('/api/portal/compute-runtime', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, id, payload: payload || {} }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: apiError(json, 'The runtime action was not completed.'), data: {} };
  return { ok: true, error: null, data: dataOf(json) };
}

export async function listDurableObjectState(id: string): Promise<{
  ok: boolean;
  error: string | null;
  entries: DurableStateEntry[];
}> {
  const result = await runtimeGet(`?kind=durable-objects&id=${encodeURIComponent(id)}`);
  if (!result.ok) return { ok: false, error: result.error, entries: [] };
  const entries = asList(result.data.entries).map((item) => ({
    key: text(item.key),
    value: item.value == null ? '' : String(item.value),
    updated_at: item.updated_at ? String(item.updated_at) : null,
  }));
  return { ok: true, error: null, entries };
}

export async function putDurableObjectState(
  id: string,
  key: string,
  value: string,
): Promise<{ ok: boolean; error: string | null }> {
  const result = await runtimePost('do.put', id, { key, value });
  return { ok: result.ok, error: result.error };
}

export async function getDurableObjectState(
  id: string,
  key: string,
): Promise<{ ok: boolean; error: string | null; value: string | null }> {
  const result = await runtimePost('do.get', id, { key });
  if (!result.ok) return { ok: false, error: result.error, value: null };
  const value = result.data.value;
  return { ok: true, error: null, value: value == null ? null : String(value) };
}

export async function deleteDurableObjectState(
  id: string,
  key: string,
): Promise<{ ok: boolean; error: string | null }> {
  const result = await runtimePost('do.delete', id, { key });
  return { ok: result.ok, error: result.error };
}

export async function checkDurableObjectAlarm(id: string): Promise<{
  ok: boolean;
  error: string | null;
  alarmAt: string | null;
  due: boolean;
  reason: string;
}> {
  const result = await runtimePost('do.alarm', id);
  if (!result.ok) {
    return { ok: false, error: result.error, alarmAt: null, due: false, reason: '' };
  }
  return {
    ok: true,
    error: null,
    alarmAt: result.data.alarmAt ? String(result.data.alarmAt) : null,
    due: Boolean(result.data.due),
    reason: text(result.data.reason),
  };
}

export async function runWorkflowSteps(id: string): Promise<{
  ok: boolean;
  error: string | null;
  status: string;
  output: string;
  steps: WorkflowStepResult[];
  resource: ComputeCatalogRow | null;
}> {
  const result = await runtimePost('wf.run', id);
  if (!result.ok) {
    return { ok: false, error: result.error, status: '', output: '', steps: [], resource: null };
  }
  const resource =
    result.data.resource && typeof result.data.resource === 'object'
      ? mapRow(asRecord(result.data.resource), 'workflows')
      : null;
  const steps = asList(result.data.steps).map((item) => ({
    op: text(item.op),
    detail: text(item.detail),
    ok: Boolean(item.ok),
    output: item.output == null ? '' : String(item.output),
  }));
  return {
    ok: true,
    error: null,
    status: text(result.data.status),
    output: result.data.output == null ? '' : String(result.data.output),
    steps,
    resource,
  };
}

export async function readWorkflowLastRun(id: string): Promise<{
  ok: boolean;
  error: string | null;
  last: Record<string, unknown> | null;
}> {
  const result = await runtimeGet(`?kind=workflows&id=${encodeURIComponent(id)}`);
  if (!result.ok) return { ok: false, error: result.error, last: null };
  const last = result.data.last;
  if (!last || typeof last !== 'object' || Array.isArray(last)) return { ok: true, error: null, last: null };
  return { ok: true, error: null, last: last as Record<string, unknown> };
}
