'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleDisclosure, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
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

  useDeskSync({ path: '/portal/account/tagged-resources', onRemoteChange: () => void load() });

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

  const grouped = useMemo(() => {
    const map = new Map<string, CatalogRow[]>();
    for (const row of filtered) {
      for (const tag of tagsOf(row)) {
        const list = map.get(tag) || [];
        list.push(row);
        map.set(tag, list);
      }
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Tagged resources"
        description={`${tagged.length} tagged record${tagged.length === 1 ? '' : 's'}`}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/profile', label: 'Account' },
          { label: 'Tagged resources' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter name, desk, or tag" />
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading tagged records…</p> : null}
      {!loading && grouped.length === 0 ? (
        <ConsoleEmpty title="No tagged resources" hint="Add a tags field on a catalog record. Empty stays empty." />
      ) : null}
      {!loading && grouped.length > 0
        ? grouped.map(([tag, items]) => (
            <ConsoleDisclosure key={tag} title={`${tag} · ${items.length}`} defaultOpen={grouped.length <= 4}>
              <ul className="divide-y divide-hairline rounded border border-hairline">
                {items.map((row) => {
                  const service = row.kind ? catalogServiceById(row.kind) : null;
                  return (
                    <li key={`${tag}-${row.id}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <div>
                        <p className="font-medium">{row.name || row.id}</p>
                        <p className="text-[11px] text-text-muted-v4">{service?.label || row.kind || 'catalog'}</p>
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
            </ConsoleDisclosure>
          ))
        : null}
    </div>
  );
}
