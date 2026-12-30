'use client';

import { useCallback, useEffect, useState } from 'react';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { CatalogProductConsole } from '@/components/portal/CatalogProductConsole';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { catalogProductById } from '@/lib/portal/catalog-products';
import { apiErrorMessage, deskContract, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { deskActionBody, deskComms, deskCreateBody } from '@/lib/portal/desk-comms';
import { optimisticApply, useDeskSync } from '@/hooks/use-desk-sync';

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

const PROBE_KINDS = new Set(['load-balancing', 'spectrum', 'wan', 'network-routes', 'dex']);
const UNAVAILABLE_PRODUCT_ACTIONS = new Set(['deploy', 'run', 'trigger', 'purge', 'health_check']);

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function dataOf(json: unknown): Record<string, unknown> {
  const root = asRecord(json);
  return asRecord(root.data && typeof root.data === 'object' ? root.data : root);
}

function parseAiSearchDocs(raw: unknown): Array<{ id: string; title: string; body: string }> {
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, index) => {
        const row = asRecord(item);
        const id = String(row.id || index + 1);
        return { id, title: String(row.title || id), body: String(row.body || '') };
      })
      .filter((doc) => doc.body);
  } catch {
    return [];
  }
}

export function CatalogDesk({ id, leaf }: { id: string; leaf?: string }) {
  const service = catalogServiceById(id);
  const contract = service ? deskContract(service) : null;
  const plan = service ? deskComms(service) : null;
  const product = catalogProductById(id);
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const path = service?.href || `/portal/desk/${id}`;
  const activeLeaf = leaf || 'overview';

  const loadEvents = useCallback(
    async (resourceId?: string) => {
      if (!plan) return;
      const target = resourceId || rows[0]?.id;
      if (!target) {
        setEvents([]);
        return;
      }
      const res = await fetch(plan.api.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deskActionBody(plan, target, activeLeaf === 'metrics' || activeLeaf === 'analytics' ? 'metrics' : 'logs')),
      });
      const json = await res.json().catch(() => null);
      setEvents((json?.data?.events || []) as EventRow[]);
    },
    [plan, rows, activeLeaf],
  );

  const load = useCallback(async () => {
    if (!contract || !plan) return;
    setLoading(true);
    const res = await fetch(plan.api.list, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'This desk could not be loaded.'));
      setRows([]);
    } else {
      setError(null);
      setRows(extractDeskRows(json));
    }
    setLoading(false);
  }, [contract, plan]);

  const { live } = useDeskSync({
    path,
    onRemoteChange: () => {
      void load();
    },
  });

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!rows[0]) {
      setEvents([]);
      return;
    }
    void loadEvents(rows[0].id);
  }, [rows, loadEvents]);

  if (!service || !contract) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }

  if (!product) {
    return <ConsoleEmpty title="Unknown catalog product" hint="That catalog desk has no product console on this portal." />;
  }

  if (leaf && !contract.leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  async function create(input: { name: string; environment: string; metadata: Record<string, string> }) {
    if (!contract?.inventoryKind || !plan) return;
    const optimistic: DeskRow = {
      id: `tmp-${Date.now()}`,
      name: input.name,
      status: 'recorded',
      environment: input.environment || null,
      metadata: input.metadata,
    };
    setRows((prev) => optimisticApply(prev, optimistic));
    const res = await fetch(plan.api.create, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskCreateBody(plan, input)),
    });
    if (!res.ok) {
      setRows((prev) => prev.filter((row) => row.id !== optimistic.id));
      const json = await res.json().catch(() => null);
      const message = apiErrorMessage(json, 'The record was not saved.');
      setError(message);
      setLastResult(message);
      return;
    }
    setLastResult(`Created ${input.name}`);
    await load();
  }

  async function run(row: DeskRow, action: string, payload?: Record<string, string>) {
    if (!contract?.inventoryKind || !plan) return;

    if (action === 'health_check') {
      if (!PROBE_KINDS.has(contract.id)) {
        const message = 'Health check is unavailable on this catalog desk.';
        setError(message);
        setLastResult(message);
        return;
      }
      const res = await fetch('/api/portal/zt-network-desk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: contract.id, id: row.id, action: 'probe' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const message = apiErrorMessage(json, 'The origin probe did not complete.');
        setError(message);
        setLastResult(message);
      } else {
        const probe = asRecord(dataOf(json).probe);
        const status = probe.ok === true ? 'healthy' : 'unhealthy';
        const detail = probe.error ? String(probe.error) : probe.status != null ? `HTTP ${probe.status}` : status;
        setError(null);
        setLastResult(`Probe ${status} on ${row.name}: ${detail}`);
      }
      await load();
      return;
    }

    if (action === 'run' && contract.id === 'workers-ai') {
      const prompt = String(payload?.promptNote || payload?.prompt || payload?.value || row.metadata?.promptNote || '').trim();
      const model = String(payload?.model || row.metadata?.model || '').trim();
      if (!prompt) {
        const message = 'A prompt is required before the playground can run.';
        setError(message);
        setLastResult(message);
        return;
      }
      const res = await fetch('/api/cloud/ai-gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test_prompt', prompt, model: model || undefined }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const message = apiErrorMessage(json, 'The playground did not return a completion.');
        setError(message);
        setLastResult(message);
      } else {
        const data = dataOf(json);
        const completion = String(data.response || data.output || '').trim();
        setError(null);
        setLastResult(completion ? `Playground answered: ${completion.slice(0, 240)}` : 'Playground returned with no completion text.');
        if (prompt) {
          await fetch(plan.api.action, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(deskActionBody(plan, row.id, 'settings', { key: 'promptNote', value: prompt })),
          });
        }
      }
      await load();
      return;
    }

    if (UNAVAILABLE_PRODUCT_ACTIONS.has(action)) {
      const message = `${action.replace('_', ' ')} is unavailable on this catalog desk. No product runtime is attached.`;
      setError(message);
      setLastResult(message);
      return;
    }

    setRows((prev) => optimisticApply(prev, { ...row, status: action === 'disable' ? 'disabled' : row.status }));
    const res = await fetch(plan.api.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskActionBody(plan, row.id, action, payload)),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const message = apiErrorMessage(json, 'The desk action was not saved.');
      setError(message);
      setLastResult(message);
    } else if (action === 'test_webhook') {
      const resource = asRecord(dataOf(json).resource);
      const metadata = asRecord(resource.metadata);
      const status = metadata.lastDeliveryStatus;
      setError(null);
      setLastResult(
        status === 0 || status == null
          ? `Webhook POST to ${row.name} did not complete.`
          : `Webhook POST to ${row.name} returned HTTP ${status}.`,
      );
    } else {
      setLastResult(`${action} saved on ${row.name}${json?.data?.resource?.revision ? ` · rev ${json.data.resource.revision}` : ''}`);
      if (json?.data?.events) setEvents((json.data.events || []) as EventRow[]);
    }

    if (res.ok && action === 'query' && contract.id === 'ai-search') {
      const query = String(payload?.query || payload?.value || '').trim();
      if (query) {
        const retrieved = await fetch('/api/cloud/ai-gateway', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'retrieve',
            query,
            documents: parseAiSearchDocs(row.metadata?.documentsJson),
          }),
        });
        const retrieveJson = await retrieved.json().catch(() => null);
        if (!retrieved.ok) {
          const message = apiErrorMessage(retrieveJson, 'Retrieval did not return hits.');
          setError(message);
          setLastResult(message);
        } else {
          const hits = dataOf(retrieveJson).hits;
          const count = Array.isArray(hits) ? hits.length : 0;
          setLastResult(`Retrieval returned ${count} hit${count === 1 ? '' : 's'} for ${row.name}.`);
        }
      }
    }

    await load();
  }

  async function save(row: DeskRow, metadata: Record<string, string>) {
    if (!contract?.inventoryKind || !plan) return;
    for (const [key, value] of Object.entries(metadata)) {
      const res = await fetch(plan.api.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deskActionBody(plan, row.id, 'settings', { key, value })),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        const message = apiErrorMessage(json, 'The record was not updated.');
        setError(message);
        setLastResult(message);
        await load();
        return;
      }
    }
    setLastResult(`Saved settings on ${row.name}`);
    await load();
  }

  async function remove(row: DeskRow) {
    if (!contract || !plan) return;
    setRows((prev) => prev.filter((item) => item.id !== row.id));
    const res = await fetch(`${plan.api.remove}?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      const message = apiErrorMessage(json, 'The record was not deleted.');
      setError(message);
      setLastResult(message);
    } else {
      setLastResult(`Deleted ${row.name}`);
    }
    await load();
  }

  return (
    <CatalogProductConsole
      contract={contract}
      leaf={leaf}
      rows={rows}
      events={events}
      loading={loading}
      error={error}
      live={live}
      backendNote={plan?.honesty}
      lastResult={lastResult}
      onRefresh={() => void load()}
      onCreate={create}
      onSave={save}
      onAction={run}
      onDelete={remove}
    />
  );
}
