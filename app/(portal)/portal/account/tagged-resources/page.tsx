'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

type CatalogRow = {
  id: string;
  kind?: string;
  name?: string;
  status?: string;
  metadata?: Record<string, unknown> | null;
};

function tagsOf(row: CatalogRow): string[] {
  const meta = row.metadata || {};
  const raw = meta.tags ?? meta.tag ?? meta.labels;
  if (Array.isArray(raw)) return raw.map((item) => String(item).trim()).filter(Boolean);
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export default function TaggedResourcesPage() {
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/portal/catalog?kind=all', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setRows([]);
      setError(apiErrorMessage(json, 'Tagged records could not be loaded.'));
      setLoading(false);
      return;
    }
    setRows(Array.isArray(json?.data?.resources) ? json.data.resources : []);
    setError('');
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/account/tagged-resources', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const tagged = useMemo(() => rows.filter((row) => tagsOf(row).length > 0), [rows]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tagged;
    return tagged.filter((row) =>
      [row.name, row.kind, row.status, ...tagsOf(row)].some((value) => String(value || '').toLowerCase().includes(q)),
    );
  }, [tagged, search]);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Tagged resources"
        description="Catalog records that store a tags, tag, or labels field. Empty stays empty. This list does not invent tags."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/profile', label: 'Account' },
          { label: 'Tagged resources' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleStatStrip
        items={[
          { label: 'Tagged', value: tagged.length },
          { label: 'Catalog rows', value: rows.length },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
        ]}
      />
      <ConsoleToolbar>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Filter name, desk, or tag"
          className="h-8 min-w-[16rem] flex-1 rounded border border-hairline bg-background px-2 text-sm"
        />
      </ConsoleToolbar>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading tagged records…</p> : null}
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty
          title="No tagged resources"
          hint="Add a tags field on a catalog record. Empty stays empty."
        />
      ) : null}
      {!loading && filtered.length > 0 ? (
        <ul className="divide-y divide-hairline rounded border border-hairline">
          {filtered.map((row) => {
            const service = row.kind ? catalogServiceById(row.kind) : null;
            return (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{row.name || row.id}</p>
                  <p className="text-[11px] text-text-muted-v4">
                    {service?.label || row.kind || 'catalog'} · {tagsOf(row).join(', ')}
                  </p>
                </div>
                {service ? (
                  <Link href={service.href} className="text-signal underline">
                    Open desk
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
