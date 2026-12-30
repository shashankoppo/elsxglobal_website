'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'audit-log';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

type AuditRow = {
  id: string;
  actor: string;
  action: string;
  detail: string;
  kind: string;
  created_at: string;
  source: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function mapEvent(raw: Record<string, unknown>, source: string): AuditRow {
  return {
    id: String(raw.id || `${source}-${raw.created_at || ''}-${raw.action || raw.event_type || ''}`),
    actor: String(raw.actor || raw.actor_user_id || raw.user_id || 'account'),
    action: String(raw.action || raw.event_type || raw.stage || 'event'),
    detail: String(raw.detail || raw.note || raw.outcome || raw.channel || ''),
    kind: String(raw.kind || raw.channel || raw.journey || source),
    created_at: String(raw.created_at || ''),
    source,
  };
}

export function AuditLogConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [connected, setConnected] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const recent = await fetch('/api/sync/recent?limit=100', { cache: 'no-store' });
    const recentJson = await recent.json().catch(() => null);
    const mapped: AuditRow[] = [];
    if (recent.ok) {
      setConnected(true);
      const events = Array.isArray(recentJson?.data?.events) ? recentJson.data.events : [];
      for (const item of events) mapped.push(mapEvent(asRecord(item), item?.kind ? 'catalog' : 'bus'));
    } else {
      setConnected(false);
    }

    const catalog = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store' });
    const catalogJson = await catalog.json().catch(() => null);
    if (catalog.ok) {
      const resources = Array.isArray(catalogJson?.data?.resources) ? catalogJson.data.resources : [];
      for (const item of resources) {
        const row = asRecord(item);
        const metadata = asRecord(row.metadata);
        mapped.push({
          id: String(row.id),
          actor: String(metadata.actor || row.actor_id || 'account'),
          action: String(metadata.actionNote || row.name || 'catalog'),
          detail: String(metadata.whenNote || row.status || ''),
          kind: KIND,
          created_at: String(row.updated_at || row.created_at || ''),
          source: 'catalog-row',
        });
      }
    }

    if (!recent.ok && !catalog.ok) {
      setError(apiErrorMessage(recentJson, apiErrorMessage(catalogJson, 'Audit rows could not be loaded.')));
      setRows([]);
    } else {
      setError(recent.ok ? null : apiErrorMessage(recentJson, 'Live activity could not be loaded. Catalog rows are shown when present.'));
      const seen = new Set<string>();
      const next = mapped
        .filter((row) => {
          if (seen.has(row.id)) return false;
          seen.add(row.id);
          return true;
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      setRows(next);
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: service?.href || '/portal/desk/audit-log', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (sourceFilter && row.source !== sourceFilter) return false;
      if (!q) return true;
      return `${row.actor} ${row.action} ${row.detail} ${row.kind} ${row.source}`.toLowerCase().includes(q);
    });
  }, [rows, search, sourceFilter]);

  if (!service) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={service.label}
        description="Read-only account mutation history. Rows appear only after a writer records them."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/settings', label: 'Settings' },
          { label: service.label },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={connected}
        provider="Audit activity"
        detail={connected ? 'Recent catalog and bus events are loaded for this account.' : 'Activity feed is unavailable. Catalog audit rows are used when present.'}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Rows" value={loading ? null : rows.length} />
        <HonestMeter label="Catalog" value={loading ? null : rows.filter((row) => row.source !== 'bus').length} />
        <HonestMeter label="Bus" value={loading ? null : rows.filter((row) => row.source === 'bus').length} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'}. This desk is read-only. Empty stays empty.
      </p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading audit rows…</p> : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search audit rows">
        <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} className={inputClass} aria-label="Filter source">
          <option value="">All sources</option>
          <option value="catalog">catalog</option>
          <option value="bus">bus</option>
          <option value="catalog-row">catalog-row</option>
        </select>
      </ConsoleToolbar>

      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title="No audit rows" hint="Empty stays empty until a desk write or lifecycle event is recorded." />
      ) : null}

      {!loading && filtered.length > 0 ? (
        <div className="overflow-x-auto rounded border border-hairline">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-text-muted-v4">
              <tr>
                <th className="p-2">When</th>
                <th className="p-2">Actor</th>
                <th className="p-2">Action</th>
                <th className="p-2">Kind</th>
                <th className="p-2">Detail</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id} className="border-t border-hairline">
                  <td className="p-2 text-text-muted-v4">{row.created_at || '—'}</td>
                  <td className="p-2">{row.actor}</td>
                  <td className="p-2">{row.action}</td>
                  <td className="p-2">{row.kind}</td>
                  <td className="p-2 text-text-muted-v4">{row.detail || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

export default AuditLogConsole;
