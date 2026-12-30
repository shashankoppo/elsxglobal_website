'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { catalogProductById, metaText } from '@/lib/portal/catalog-products';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'webhooks';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

function lastDelivery(row: DeskRow): string {
  const at = metaText(row.metadata, 'lastDeliveryAt') || metaText(row.metadata, 'lastDelivery');
  const status = metaText(row.metadata, 'lastDeliveryStatus');
  if (!at && !status) return '';
  if (at && status) return `${at} · HTTP ${status}`;
  return at || `HTTP ${status}`;
}

export function WebhooksConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const product = catalogProductById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState('create,delete');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState('');
  const [editEvents, setEditEvents] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'Webhooks could not be loaded.'));
      setRows([]);
    } else {
      setError(null);
      setRows(extractDeskRows(json));
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: service?.href || '/portal/desk/webhooks', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (!q) return true;
      return `${row.name} ${row.status} ${metaText(row.metadata, 'url')} ${metaText(row.metadata, 'events')}`.toLowerCase().includes(q);
    });
  }, [rows, search, statusFilter]);

  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) {
      setEditUrl('');
      setEditEvents('');
      return;
    }
    setEditUrl(metaText(selected.metadata, 'url'));
    setEditEvents(metaText(selected.metadata, 'events'));
  }, [selected]);

  if (!service || !product) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  async function create() {
    if (!name.trim() || !url.trim()) return;
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, name: name.trim(), metadata: { url: url.trim(), events: events.trim() } }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The webhook was not saved.'));
      return;
    }
    setName('');
    setUrl('');
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    setBusy(true);
    for (const [key, value] of [
      ['url', editUrl.trim()],
      ['events', editEvents.trim()],
    ] as const) {
      const res = await fetch('/api/portal/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: KIND, id: selected.id, action: 'settings', payload: { key, value } }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(apiErrorMessage(json, 'The webhook was not updated.'));
        setBusy(false);
        await load();
        return;
      }
    }
    setBusy(false);
    await load();
  }

  async function testSelected() {
    if (!selected) return;
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: KIND,
        id: selected.id,
        action: 'test_webhook',
        payload: { url: editUrl.trim() || metaText(selected.metadata, 'url') },
      }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The webhook test was not recorded.'));
    await load();
  }

  async function run(row: DeskRow, action: string) {
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, id: row.id, action }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The webhook action was not saved.'));
    await load();
  }

  async function remove(row: DeskRow) {
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The webhook was not revoked.'));
    await load();
  }

  const delivered = rows.filter((row) => Boolean(lastDelivery(row))).length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={service.label}
        description={service.summary}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/integrations', label: 'Integrations' },
          { label: service.label },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={false}
        provider="Webhook delivery"
        detail="Endpoints persist on the in-process catalog. Last delivery stays empty until a test or writer records it."
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Webhooks" value={loading ? null : rows.length} />
        <HonestMeter label="Recorded delivery" value={loading ? null : delivered} />
        <HonestMeter label="Disabled" value={loading ? null : rows.filter((row) => row.status === 'disabled').length} />
      </div>
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}. {product.honesty}</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading webhooks…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'records' ? (
        <div className="space-y-2 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record webhook</p>
          <div className="grid gap-2 md:grid-cols-3">
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="billing-hook" className={inputClass} />
            </label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              URL
              <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/hook" className={inputClass} />
            </label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Events
              <input value={events} onChange={(event) => setEvents(event.target.value)} placeholder="create,delete" className={inputClass} />
            </label>
          </div>
          <ConsoleBtn variant="primary" onClick={() => void create()} disabled={busy || !name.trim() || !url.trim()}>
            Save webhook
          </ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search webhooks">
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClass} aria-label="Filter status">
          <option value="">All statuses</option>
          <option value="recorded">recorded</option>
          <option value="disabled">disabled</option>
        </select>
      </ConsoleToolbar>

      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No webhooks" hint={product.emptyHint} /> : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">URL</th>
                  <th className="p-2">Last delivery</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">
                      <button type="button" className="font-medium underline" onClick={() => setSelectedId(row.id)}>
                        {row.name}
                      </button>
                    </td>
                    <td className="p-2 text-text-muted-v4">{metaText(row.metadata, 'url') || '—'}</td>
                    <td className="p-2 text-text-muted-v4">{lastDelivery(row) || '—'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">Last delivery: {lastDelivery(selected) || 'Unavailable'}</p>
              <label className="grid gap-1 text-xs text-text-muted-v4">
                URL
                <input value={editUrl} onChange={(event) => setEditUrl(event.target.value)} className={inputClass} />
              </label>
              <label className="grid gap-1 text-xs text-text-muted-v4">
                Events
                <input value={editEvents} onChange={(event) => setEditEvents(event.target.value)} className={inputClass} />
              </label>
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn variant="primary" onClick={() => void saveSelected()} disabled={busy || !editUrl.trim()}>
                  Save URL
                </ConsoleBtn>
                <ConsoleBtn onClick={() => void testSelected()} disabled={busy}>
                  Test delivery
                </ConsoleBtn>
                <ConsoleBtn onClick={() => void run(selected, selected.status === 'disabled' ? 'enable' : 'disable')} disabled={busy}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove(selected)} disabled={busy}>
                  Revoke
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default WebhooksConsole;
