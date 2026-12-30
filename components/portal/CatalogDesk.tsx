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

const EVENT_LEAVES = new Set(['logs', 'events', 'metrics', 'analytics', 'query']);

export function CatalogDesk({ id, leaf }: { id: string; leaf?: string }) {
  const service = catalogServiceById(id);
  const contract = service ? deskContract(service) : null;
  const plan = service ? deskComms(service) : null;
  const product = catalogProductById(id);
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const path = service?.href || `/portal/desk/${id}`;
  const activeLeaf = leaf || 'overview';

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
    if (!contract || !plan || !rows[0] || !EVENT_LEAVES.has(activeLeaf)) return;
    void fetch(plan.api.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskActionBody(plan, rows[0].id, activeLeaf === 'metrics' || activeLeaf === 'analytics' ? 'metrics' : 'logs')),
    })
      .then((res) => res.json().catch(() => null))
      .then((json) => setEvents((json?.data?.events || []) as EventRow[]))
      .catch(() => setEvents([]));
  }, [contract, plan, activeLeaf, rows]);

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
      setError(apiErrorMessage(json, 'The record was not saved.'));
      return;
    }
    await load();
  }

  async function run(row: DeskRow, action: string, payload?: Record<string, string>) {
    if (!contract?.inventoryKind || !plan) return;
    setRows((prev) => optimisticApply(prev, { ...row, status: action === 'disable' ? 'disabled' : row.status }));
    const res = await fetch(plan.api.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskActionBody(plan, row.id, action, payload)),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The desk action was not saved.'));
    } else if (json?.data?.events) {
      setEvents((json.data.events || []) as EventRow[]);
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
        setError(apiErrorMessage(json, 'The record was not updated.'));
        await load();
        return;
      }
    }
    await load();
  }

  async function remove(row: DeskRow) {
    if (!contract || !plan) return;
    setRows((prev) => prev.filter((item) => item.id !== row.id));
    await fetch(`${plan.api.remove}?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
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
      onRefresh={() => void load()}
      onCreate={create}
      onSave={save}
      onAction={run}
      onDelete={remove}
    />
  );
}
