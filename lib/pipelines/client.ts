import { apiErrorMessage } from '@/lib/portal/desk-contract';
import type { PipelineDeskPayload, PipelineEvent, PipelineRecord, PipelineStoreKind } from '@/lib/pipelines/types';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function dataOf(payload: unknown): Record<string, unknown> {
  const root = asRecord(payload);
  const data = root.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) return asRecord(data);
  return root;
}

async function readJson(res: Response): Promise<unknown> {
  return res.json().catch(() => null);
}

export async function loadPipelineDesk(id?: string): Promise<{ desk: PipelineDeskPayload | null; error: string | null }> {
  const query = id ? `?id=${encodeURIComponent(id)}` : '';
  const res = await fetch(`/api/portal/pipelines${query}`, { cache: 'no-store', credentials: 'include' });
  const json = await readJson(res);
  if (!res.ok) return { desk: null, error: apiErrorMessage(json, 'Pipelines could not be loaded.') };
  const data = dataOf(json);
  return {
    desk: {
      pipelines: Array.isArray(data.pipelines) ? (data.pipelines as PipelineRecord[]) : [],
      stores: {
        kv: Array.isArray(asRecord(data.stores).kv) ? (asRecord(data.stores).kv as PipelineDeskPayload['stores']['kv']) : [],
        buckets: Array.isArray(asRecord(data.stores).buckets)
          ? (asRecord(data.stores).buckets as PipelineDeskPayload['stores']['buckets'])
          : [],
      },
      meters: {
        pipelines: typeof asRecord(data.meters).pipelines === 'number' ? Number(asRecord(data.meters).pipelines) : null,
        kvNamespaces: typeof asRecord(data.meters).kvNamespaces === 'number' ? Number(asRecord(data.meters).kvNamespaces) : null,
        buckets: typeof asRecord(data.meters).buckets === 'number' ? Number(asRecord(data.meters).buckets) : null,
        lastCopied: typeof asRecord(data.meters).lastCopied === 'number' ? Number(asRecord(data.meters).lastCopied) : null,
      },
      provider: {
        connected: Boolean(asRecord(data.provider).connected),
        name: String(asRecord(data.provider).name || 'Account KV and object stores'),
        detail: String(asRecord(data.provider).detail || ''),
      },
      events: Array.isArray(data.events) ? (data.events as PipelineEvent[]) : [],
    },
    error: null,
  };
}

export async function createPipeline(input: {
  name: string;
  sourceType: PipelineStoreKind;
  source: string;
  sinkType: PipelineStoreKind;
  sink: string;
}): Promise<{ error: string | null }> {
  const res = await fetch('/api/portal/pipelines', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'create', ...input }),
  });
  const json = await readJson(res);
  return { error: res.ok ? null : apiErrorMessage(json, 'The pipeline was not saved.') };
}

export async function savePipeline(input: {
  id: string;
  sourceType: PipelineStoreKind;
  source: string;
  sinkType: PipelineStoreKind;
  sink: string;
}): Promise<{ error: string | null }> {
  const res = await fetch('/api/portal/pipelines', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'settings', ...input }),
  });
  const json = await readJson(res);
  return { error: res.ok ? null : apiErrorMessage(json, 'Pipeline settings were not saved.') };
}

export async function runPipeline(id: string): Promise<{
  copied: number | null;
  error: string | null;
  detail: string | null;
}> {
  const res = await fetch('/api/portal/pipelines', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'run', id }),
  });
  const json = await readJson(res);
  const data = dataOf(json);
  if (!res.ok) {
    return {
      copied: typeof data.copied === 'number' ? data.copied : null,
      error: apiErrorMessage(json, 'The pipeline run did not finish.'),
      detail: typeof data.detail === 'string' ? data.detail : null,
    };
  }
  return {
    copied: typeof data.copied === 'number' ? data.copied : null,
    error: null,
    detail: typeof data.detail === 'string' ? data.detail : null,
  };
}

export async function deletePipeline(id: string): Promise<{ error: string | null }> {
  const res = await fetch(`/api/portal/pipelines?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const json = await readJson(res);
  return { error: res.ok ? null : apiErrorMessage(json, 'The pipeline was not deleted.') };
}
