'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { catalogProductById, createMetadataFromFields, metaText, type CatalogProductField } from '@/lib/portal/catalog-products';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'monetization-settlements';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[5.5rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm';

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: CatalogProductField;
  value: string;
  onChange: (value: string) => void;
}) {
  if (field.type === 'textarea') {
    return (
      <label className="grid gap-1 text-xs text-text-muted-v4">
        {field.label}
        <textarea value={value} onChange={(event) => onChange(event.target.value)} placeholder={field.placeholder} className={areaClass} />
      </label>
    );
  }
  if (field.type === 'select') {
    return (
      <label className="grid gap-1 text-xs text-text-muted-v4">
        {field.label}
        <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
          <option value="">Select</option>
          {(field.options || []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <label className="grid gap-1 text-xs text-text-muted-v4">
      {field.label}
      <input
        type={field.type === 'password' ? 'password' : field.type === 'number' ? 'number' : 'text'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder || field.label}
        className={inputClass}
        autoComplete={field.secret ? 'new-password' : undefined}
      />
    </label>
  );
}

function haystack(row: DeskRow): string {
  return `${row.name} ${row.status} ${row.environment || ''} ${Object.values(row.metadata || {}).join(' ')}`.toLowerCase();
}

export function MonetizationSettlementsConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const product = catalogProductById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [createValues, setCreateValues] = useState<Record<string, string>>({});
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'This desk could not be loaded.'));
      setRows([]);
    } else {
      setError(null);
      setRows(extractDeskRows(json));
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: service?.href || `/portal/desk/${KIND}`, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (!q) return true;
      return haystack(row).includes(q);
    });
  }, [rows, search, statusFilter]);

  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected || !product) {
      setEditValues({});
      return;
    }
    const next: Record<string, string> = {};
    for (const field of product.fields) {
      if (field.secret) continue;
      next[field.key] = metaText(selected.metadata, field.key) || (field.key === 'environment' ? selected.environment || '' : '');
    }
    setEditValues(next);
    setEditing(false);
  }, [selected, product]);

  useEffect(() => {
    if (activeLeaf !== 'events' && activeLeaf !== 'logs') return;
    const id = selected?.id;
    if (!id) {
      setEvents([]);
      return;
    }
    void fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, id, action: 'logs' }),
    })
      .then((res) => res.json().catch(() => null))
      .then((json) => setEvents((json?.data?.events || []) as EventRow[]))
      .catch(() => setEvents([]));
  }, [activeLeaf, selected?.id]);

  if (!service || !product) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  const leafDef = leaves.find((item) => item.id === activeLeaf) || leaves[0];
  const recorded = rows.filter((row) => row.status !== 'disabled').length;
  const disabled = rows.filter((row) => row.status === 'disabled').length;

  async function create() {
    if (!name.trim() || !product) return;
    setBusy(true);
    const metadata = createMetadataFromFields(product.fields, createValues);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: KIND,
        name: name.trim(),
        environment: (createValues.environment || '').trim() || null,
        metadata,
      }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The record was not saved.'));
      return;
    }
    setName('');
    setCreateValues({});
    await load();
  }

  async function saveEdit() {
    if (!selected || !product) return;
    setBusy(true);
    for (const field of product.fields) {
      if (field.edit === false || field.secret) continue;
      const value = (editValues[field.key] || '').trim();
      const res = await fetch('/api/portal/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: KIND, id: selected.id, action: 'settings', payload: { key: field.key, value } }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(apiErrorMessage(json, 'The record was not updated.'));
        setBusy(false);
        await load();
        return;
      }
    }
    setEditing(false);
    setBusy(false);
    await load();
  }

  async function run(row: DeskRow, action: string, payload?: Record<string, string>) {
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, id: row.id, action, payload }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The desk action was not saved.'));
    else if (json?.data?.events) setEvents((json.data.events || []) as EventRow[]);
    await load();
  }

  async function remove(row: DeskRow) {
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The record was not deleted.'));
    await load();
  }

  const showCreate = activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'rules';
  const showEvents = activeLeaf === 'events' || activeLeaf === 'logs' || Boolean(product.leafCopy[activeLeaf]?.fields.length === 0 && activeLeaf === 'events');

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={service.label}
        description={service.summary}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: `/portal/hub/${service.group}`, label: service.group },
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
        provider={service.label}
        detail="No dedicated adapter is attached for this desk. Records persist on the in-process catalog for this deployment."
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label={product.resourceNoun} value={loading ? null : rows.length} />
        <HonestMeter label="Recorded" value={loading ? null : recorded} />
        <HonestMeter label="Disabled" value={loading ? null : disabled} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · {product.honesty}
      </p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading {service.label}…</p> : null}

      {showCreate ? (
        <div className="space-y-2 rounded border border-hairline p-3">
          <p className="text-sm font-medium">{product.createTitle}</p>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="resource-name" className={inputClass} />
            </label>
            {product.fields
              .filter((field) => field.create !== false && !field.secret)
              .map((field) => (
                <FieldInput
                  key={field.key}
                  field={field}
                  value={createValues[field.key] || ''}
                  onChange={(value) => setCreateValues((prev) => ({ ...prev, [field.key]: value }))}
                />
              ))}
          </div>
          <ConsoleBtn variant="primary" onClick={() => void create()} disabled={busy || !name.trim()}>
            Create {product.resourceNoun}
          </ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder={`Search ${service.label}`}>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClass} aria-label="Filter status">
          <option value="">All statuses</option>
          <option value="recorded">recorded</option>
          <option value="disabled">disabled</option>
        </select>
      </ConsoleToolbar>

      {!loading && filtered.length === 0 ? <ConsoleEmpty title={`No ${service.label} records`} hint={product.emptyHint} /> : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  {product.columns.slice(0, 3).map((key) => (
                    <th key={key} className="p-2">
                      {product.fields.find((field) => field.key === key)?.label || key}
                    </th>
                  ))}
                  <th className="p-2">Status</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2 font-medium">{row.name}</td>
                    {product.columns.slice(0, 3).map((key) => (
                      <td key={key} className="p-2 text-text-muted-v4">
                        {metaText(row.metadata, key) || (key === 'environment' ? row.environment || '—' : '—')}
                      </td>
                    ))}
                    <td className="p-2">{row.status}</td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-1">
                        <ConsoleBtn
                          onClick={() => {
                            setSelectedId(row.id);
                            setEditing(false);
                          }}
                        >
                          Open
                        </ConsoleBtn>
                        <ConsoleBtn
                          onClick={() => {
                            setSelectedId(row.id);
                            setEditing(true);
                          }}
                        >
                          Edit
                        </ConsoleBtn>
                        <ConsoleBtn variant="danger" onClick={() => void remove(row)} disabled={busy}>
                          {product.deleteLabel}
                        </ConsoleBtn>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">
                {selected.status}
                {selected.environment ? ` · ${selected.environment}` : ''}
              </p>
              {editing ? (
                <div className="space-y-2">
                  {product.fields
                    .filter((field) => field.edit !== false && !field.secret)
                    .map((field) => (
                      <FieldInput
                        key={field.key}
                        field={field}
                        value={editValues[field.key] || ''}
                        onChange={(value) => setEditValues((prev) => ({ ...prev, [field.key]: value }))}
                      />
                    ))}
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn variant="primary" onClick={() => void saveEdit()} disabled={busy}>
                      Save {product.resourceNoun}
                    </ConsoleBtn>
                    <ConsoleBtn onClick={() => setEditing(false)}>Cancel</ConsoleBtn>
                  </div>
                </div>
              ) : (
                <div className="space-y-1 text-sm">
                  {product.columns.map((key) => (
                    <p key={key} className="text-text-muted-v4">
                      {product.fields.find((field) => field.key === key)?.label || key}: {metaText(selected.metadata, key) || '—'}
                    </p>
                  ))}
                </div>
              )}
              {activeLeaf !== 'overview' && leafDef && product.leafCopy[activeLeaf] ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{product.leafCopy[activeLeaf].title}</p>
                  <p className="text-xs text-text-muted-v4">{product.leafCopy[activeLeaf].hint}</p>
                  {product.leafCopy[activeLeaf].fields
                    .filter((field) => !field.secret)
                    .map((field) => (
                      <FieldInput
                        key={field.key}
                        field={field}
                        value={editValues[field.key] || ''}
                        onChange={(value) => setEditValues((prev) => ({ ...prev, [field.key]: value }))}
                      />
                    ))}
                  <ConsoleBtn variant="primary" onClick={() => void saveEdit()} disabled={busy}>
                    {product.leafCopy[activeLeaf].submitLabel}
                  </ConsoleBtn>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void run(selected, selected.status === 'disabled' ? 'enable' : 'disable')} disabled={busy}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove(selected)} disabled={busy}>
                  {product.deleteLabel}
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {showEvents ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">{leafDef?.label || 'Events'}</p>
          {events.length === 0 ? (
            <ConsoleEmpty title="No events yet" hint="Empty stays empty until this desk writes a change." />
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
    </div>
  );
}

export default MonetizationSettlementsConsole;
