'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'oss-stack';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

type AdapterRow = { id: string; name: string; family: string; status: string; summary: string };

export function OssStackConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [catalog, setCatalog] = useState<AdapterRow[]>([]);
  const [connectors, setConnectors] = useState<AdapterRow[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/opensource/catalog', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (res.ok) {
      setConnected(true);
      setError(null);
      const catalogRows = Array.isArray(json?.data?.catalog) ? json.data.catalog : [];
      const connectorRows = Array.isArray(json?.data?.connectors) ? json.data.connectors : [];
      setCatalog(
        catalogRows.map((row: Record<string, unknown>, index: number) => ({
          id: String(row.provider || row.id || index),
          name: String(row.name || row.provider || row.id || 'adapter'),
          family: String(row.license || row.family || 'catalog'),
          status: String(row.status || 'unknown'),
          summary: String(row.role || row.summary || ''),
        })),
      );
      setConnectors(
        connectorRows.map((row: Record<string, unknown>, index: number) => ({
          id: String(row.id || index),
          name: String(row.name || row.id || 'connector'),
          family: String(row.family || 'connector'),
          status: String(row.status || 'unknown'),
          summary: String(row.summary || ''),
        })),
      );
      setLoading(false);
      return;
    }
    setConnected(false);
    setCatalog([]);
    setConnectors([]);
    setError(apiErrorMessage(json, 'Open-source catalog could not be loaded.'));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/opensource', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const source = activeLeaf === 'events' || activeLeaf === 'probes' ? connectors : catalog;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return source.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (!q) return true;
      return `${row.name} ${row.family} ${row.status} ${row.summary}`.toLowerCase().includes(q);
    });
  }, [source, search, statusFilter]);

  if (!service) return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  if (leaf && !leaves.some((item) => item.id === leaf) && !['records', 'events'].includes(leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  const reachable = catalog.filter((row) => row.status === 'reachable' || row.status === 'ok' || row.status === 'up').length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Open-source stack"
        description="Adapter reachability is probed live. Unreachable stays unreachable."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/opensource', label: 'Open-source stack' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={connected}
        provider="Open-source adapters"
        detail={connected ? 'Catalog and connector probes loaded.' : 'Open-source catalog is unavailable. The desk shows the catalog API error.'}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Catalog" value={loading ? null : catalog.length} />
        <HonestMeter label="Connectors" value={loading ? null : connectors.length} />
        <HonestMeter label="Reachable" value={loading ? null : reachable} />
      </div>
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}. This desk reports probe status.</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading adapters…</p> : null}

      {activeLeaf === 'settings' ? (
        <ConsoleEmpty title="Adapter settings are read-only here" hint="Writes stay on the owning product console. Probe status is listed on Overview." />
      ) : (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter adapters">
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClass} aria-label="Filter status">
              <option value="">All statuses</option>
              {Array.from(new Set(source.map((row) => row.status))).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </ConsoleToolbar>
          {!loading && filtered.length === 0 ? (
            <ConsoleEmpty title="No adapters reported" hint="Unreachable stays unreachable. Empty stays empty until the catalog returns rows." />
          ) : (
            <div className="overflow-x-auto rounded border border-hairline">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-text-muted-v4">
                  <tr>
                    <th className="p-2">Name</th>
                    <th className="p-2">Family</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id} className="border-t border-hairline">
                      <td className="p-2 font-medium">{row.name}</td>
                      <td className="p-2">{row.family}</td>
                      <td className="p-2">{row.status}</td>
                      <td className="p-2 text-text-muted-v4">{row.summary || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default OssStackConsole;
