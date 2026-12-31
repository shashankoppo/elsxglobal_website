'use client';

import { useCallback, useEffect, useState } from 'react';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DeskConsole } from '@/components/portal/DeskConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { DedicatedProductLeaf } from '@/components/portal/leaves/DedicatedProductLeaf';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { apiErrorMessage, deskContract, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { deskActionBody, deskComms, deskCreateBody } from '@/lib/portal/desk-comms';
import { useDeskSync } from '@/hooks/use-desk-sync';

const PRODUCT_DESKS = new Set([
  'workers',
  'pages',
  'queues',
  'containers',
  'object-storage',
  'kv',
  'dns',
  'tunnels',
  'cache',
  'waf',
  'managed-sql',
  'ai-gateway',
  'domain-list',
]);

function CatalogFallbackLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  const service = catalogServiceById(deskId);
  const contract = service ? deskContract(service) : null;
  const plan = service ? deskComms(service) : null;
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const path = service?.href || '/portal';

  const load = useCallback(async () => {
    if (!contract || !plan) return;
    setLoading(true);
    try {
      const res = await fetch(plan.api.list, { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, 'This desk could not be loaded. Retry on this leaf.'));
      } else {
        setError(null);
        setRows(extractDeskRows(json));
      }
    } catch {
      setError('This desk could not be loaded. Check the connection and retry.');
    }
    setLoading(false);
  }, [contract, plan]);

  const { live } = useDeskSync({ path, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  if (!service || !contract) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }

  if (!contract.leaves.some((item) => item.id === leaf)) {
    return (
      <ConsoleEmpty
        title="Unknown leaf"
        hint="That sub-page is not on this desk. Use the desk tabs to open a listed leaf."
      />
    );
  }

  async function create(input: { name: string; environment: string; metadata: Record<string, string> }) {
    if (!contract || !plan) return;
    const res = await fetch(plan.api.create, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskCreateBody(plan, input)),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The record was not created. Retry on this leaf.'));
      return;
    }
    await load();
  }

  async function run(row: DeskRow, action: string, payload?: Record<string, string>) {
    if (!contract || !plan) return;
    const res = await fetch(plan.api.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskActionBody(plan, row.id, action, payload)),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The desk action was not saved. Retry on this leaf.'));
    }
    await load();
  }

  async function remove(row: DeskRow) {
    if (!contract || !plan) return;
    const res = await fetch(`${plan.api.remove}?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The record was not deleted. Retry on this leaf.'));
    }
    await load();
  }

  return (
    <DeskConsole
      contract={contract}
      leaf={leaf}
      rows={rows}
      events={[]}
      loading={loading}
      error={error}
      live={live}
      backendNote={plan?.honesty || 'Catalog desk API.'}
      onRefresh={() => void load()}
      onCreate={create}
      onAction={run}
      onDelete={remove}
    />
  );
}

export function DedicatedDeskLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId={deskId} leaf={leaf} />
      {PRODUCT_DESKS.has(deskId) ? (
        <DedicatedProductLeaf deskId={deskId} leaf={leaf} />
      ) : (
        <CatalogFallbackLeaf deskId={deskId} leaf={leaf} />
      )}
    </div>
  );
}
