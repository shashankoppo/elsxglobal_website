'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  catalogAction,
  createCatalog,
  deleteCatalog,
  listCatalog,
  matchesQuery,
  metaText,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'webhooks';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

function lastDelivery(row: CatalogResource): string {
  const at = metaText(row.metadata, 'lastDeliveryAt') || metaText(row.metadata, 'lastDelivery');
  const status = metaText(row.metadata, 'lastDeliveryStatus');
  if (!at && !status) return '';
  if (at && status) return `${at} · HTTP ${status}`;
  return at || `HTTP ${status}`;
}

export function WebhooksConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const knownLeaf = activeLeaf === 'overview' || leaves.some((item) => item.id === activeLeaf);
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [hookEvents, setHookEvents] = useState('create,delete');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState('');
  const [editEvents, setEditEvents] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const catalog = await listCatalog(KIND);
    if (catalog.error) setError(catalog.error);
    else {
      setError(null);
      setRows(catalog.rows);
      setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: service?.href || '/portal/desk/webhooks', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () =>
      rows.filter((row) =>
        matchesQuery(`${row.name} ${row.status} ${metaText(row.metadata, 'url')} ${metaText(row.metadata, 'events')}`, search),
      ),
    [rows, search],
  );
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

  const loadEvents = useCallback(async () => {
    if (!selected) {
      setEvents([]);
      return;
    }
    const result = await catalogAction(KIND, selected.id, 'logs');
    if (result.error) setError(result.error);
    setEvents(result.events);
  }, [selected]);

  useEffect(() => {
    if (activeLeaf === 'events' || activeLeaf === 'deliveries' || activeLeaf === 'overview') void loadEvents();
  }, [activeLeaf, loadEvents]);

  if (!service) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (!knownLeaf) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Webhooks. Use the desk tabs to open a listed leaf." />;
  }

  async function create() {
    if (!name.trim() || !url.trim()) return;
    setBusy(true);
    const created = await createCatalog({
      kind: KIND,
      name: name.trim(),
      metadata: { url: url.trim(), events: hookEvents.trim() },
    });
    setBusy(false);
    if (created.error) {
      setError(created.error);
      return;
    }
    setName('');
    setUrl('');
    setNotice('Webhook saved.');
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    setBusy(true);
    for (const [key, value] of [
      ['url', editUrl.trim()],
      ['events', editEvents.trim()],
    ] as const) {
      const result = await catalogAction(KIND, selected.id, 'settings', { key, value });
      if (result.error) {
        setError(result.error);
        setBusy(false);
        await load();
        return;
      }
    }
    setBusy(false);
    setNotice('Webhook target saved.');
    await load();
  }

  async function testSelected() {
    if (!selected) return;
    setBusy(true);
    const result = await catalogAction(KIND, selected.id, 'test_webhook', {
      url: editUrl.trim() || metaText(selected.metadata, 'url'),
    });
    setBusy(false);
    if (result.error) setError(result.error);
    else setNotice('Delivery test recorded. Last delivery stays empty only if the writer did not store a result.');
    await load();
    await loadEvents();
  }

  async function run(row: CatalogResource, action: string) {
    setBusy(true);
    const result = await catalogAction(KIND, row.id, action);
    setBusy(false);
    if (result.error) setError(result.error);
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Revoke webhook ${row.name}?`)) return;
    setBusy(true);
    const result = await deleteCatalog(row.id);
    setBusy(false);
    if (result.error) setError(result.error);
    else setNotice('Webhook revoked.');
    await load();
  }

  const delivered = rows.filter((row) => Boolean(lastDelivery(row))).length;
  const initialLoading = loading && rows.length === 0 && !error;
  const showCreate = activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'endpoints';

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={service.label}
        description="Outbound webhook endpoints. Last delivery stays empty until a test or writer records it."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/integrations', label: 'Integrations' },
          { label: service.label },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={false}
        provider="Webhook delivery"
        detail="Endpoints persist on this account. Test delivery POSTs the stored https URL and records the HTTP status."
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Webhooks" value={loading && rows.length === 0 ? null : rows.length} />
        <HonestMeter label="Recorded delivery" value={loading && rows.length === 0 ? null : delivered} />
        <HonestMeter label="Disabled" value={loading && rows.length === 0 ? null : rows.filter((row) => row.status === 'disabled').length} />
      </div>
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}. Empty stays empty until a write or test succeeds.</p>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {initialLoading ? <LeafLoadingPanel label={`Webhooks · ${leaves.find((item) => item.id === activeLeaf)?.label || activeLeaf}`} /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing webhooks…</p> : null}

      {!initialLoading ? (
        <>
          {showCreate ? (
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
                  <input value={hookEvents} onChange={(event) => setHookEvents(event.target.value)} placeholder="create,delete" className={inputClass} />
                </label>
              </div>
              <ConsoleBtn variant="primary" onClick={() => void create()} disabled={busy || !name.trim() || !url.trim()}>
                Save webhook
              </ConsoleBtn>
            </div>
          ) : null}

          {activeLeaf !== 'events' && activeLeaf !== 'deliveries' ? (
            <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search webhooks" />
          ) : null}

          {activeLeaf !== 'events' && activeLeaf !== 'deliveries' && !loading && filtered.length === 0 ? (
            <ConsoleEmpty title="No webhooks" hint="Save an https URL. Empty stays empty until a write succeeds." />
          ) : null}

          {activeLeaf !== 'events' && activeLeaf !== 'deliveries' && filtered.length > 0 ? (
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
                      <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                        <td className="p-2 font-medium">{row.name}</td>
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
                  {activeLeaf === 'records' || activeLeaf === 'endpoints' || activeLeaf === 'overview' ? (
                    <>
                      <label className="grid gap-1 text-xs text-text-muted-v4">
                        URL
                        <input value={editUrl} onChange={(event) => setEditUrl(event.target.value)} className={inputClass} />
                      </label>
                      <label className="grid gap-1 text-xs text-text-muted-v4">
                        Events
                        <input value={editEvents} onChange={(event) => setEditEvents(event.target.value)} className={inputClass} />
                      </label>
                      <ConsoleBtn variant="primary" onClick={() => void saveSelected()} disabled={busy || !editUrl.trim()}>
                        Save URL
                      </ConsoleBtn>
                    </>
                  ) : null}
                  {activeLeaf === 'settings' ? (
                    <>
                      <label className="grid gap-1 text-xs text-text-muted-v4">
                        Events
                        <input value={editEvents} onChange={(event) => setEditEvents(event.target.value)} className={inputClass} />
                      </label>
                      <ConsoleBtn variant="primary" onClick={() => void saveSelected()} disabled={busy || !editUrl.trim()}>
                        Save settings
                      </ConsoleBtn>
                    </>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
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

          {activeLeaf === 'events' || activeLeaf === 'deliveries' ? (
            <div className="space-y-3">
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">Test {selected.name}</p>
                  <p className="text-xs text-text-muted-v4">
                    Test POSTs {metaText(selected.metadata, 'url', 'the stored URL')} and records the HTTP status. Last delivery:{' '}
                    {lastDelivery(selected) || 'Unavailable'}
                  </p>
                  <ConsoleBtn variant="primary" onClick={() => void testSelected()} disabled={busy}>
                    Test delivery
                  </ConsoleBtn>
                </div>
              ) : (
                <ConsoleEmpty title="No webhook selected" hint="Save a webhook, then test delivery from this leaf." />
              )}
              <p className="text-sm font-medium">Delivery events</p>
              {events.length === 0 ? (
                <ConsoleEmpty title="No events yet" hint="Empty stays empty until this desk writes a change or a test runs." />
              ) : (
                events.map((event, index) => (
                  <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
                    {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
                    <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export default WebhooksConsole;
