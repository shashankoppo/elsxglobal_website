'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleDisclosure, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import type { DeskContract, DeskRow } from '@/lib/portal/desk-contract';
import {
  catalogProductById,
  createMetadataFromFields,
  leafEditorFor,
  metaText,
  type CatalogProductField,
} from '@/lib/portal/catalog-products';

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[5.5rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm';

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

function rowHaystack(row: DeskRow): string {
  return `${row.name} ${row.status} ${row.environment || ''} ${Object.values(row.metadata || {}).join(' ')}`.toLowerCase();
}

export function CatalogProductConsole({
  contract,
  leaf,
  rows,
  events,
  loading,
  error,
  live,
  backendNote,
  onRefresh,
  onCreate,
  onSave,
  onAction,
  onDelete,
}: {
  contract: DeskContract;
  leaf?: string;
  rows: DeskRow[];
  events: EventRow[];
  loading: boolean;
  error: string | null;
  live: boolean;
  backendNote?: string;
  onRefresh: () => void;
  onCreate: (input: { name: string; environment: string; metadata: Record<string, string> }) => Promise<void>;
  onSave: (row: DeskRow, metadata: Record<string, string>) => Promise<void>;
  onAction: (row: DeskRow, action: string, payload?: Record<string, string>) => Promise<void>;
  onDelete: (row: DeskRow) => Promise<void>;
}) {
  const product = catalogProductById(contract.id);
  const activeLeaf = leaf || 'overview';
  const leafDef = contract.leaves.find((item) => item.id === activeLeaf) || contract.leaves[0];
  const editor = leafEditorFor(contract.id, activeLeaf);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fieldFilter, setFieldFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [createValues, setCreateValues] = useState<Record<string, string>>({});
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [leafValues, setLeafValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (fieldFilter && product?.filterKeys.length) {
        const hit = product.filterKeys.some((key) => metaText(row.metadata, key).toLowerCase().includes(fieldFilter.toLowerCase()));
        if (!hit && !(row.environment || '').toLowerCase().includes(fieldFilter.toLowerCase())) return false;
      }
      if (!q) return true;
      return rowHaystack(row).includes(q);
    });
  }, [rows, search, statusFilter, fieldFilter, product]);

  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const disabled = rows.filter((row) => row.status === 'disabled').length;
  const recorded = rows.filter((row) => row.status !== 'disabled').length;

  useEffect(() => {
    if (!selected || !product) {
      setEditValues({});
      setLeafValues({});
      return;
    }
    const next: Record<string, string> = {};
    for (const field of product.fields) {
      if (field.secret) continue;
      next[field.key] = metaText(selected.metadata, field.key) || (field.key === 'environment' ? selected.environment || '' : '');
    }
    setEditValues(next);
    const leafNext: Record<string, string> = {};
    for (const field of editor?.fields || []) {
      leafNext[field.key] = metaText(selected.metadata, field.key);
    }
    setLeafValues(leafNext);
    setEditing(false);
  }, [selected, product, editor]);

  if (!product) {
    return <ConsoleEmpty title="Unknown catalog product" hint="That catalog desk has no product console on this portal." />;
  }

  const productDef = product;

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const metadata = createMetadataFromFields(productDef.fields, createValues);
    const environment = (createValues.environment || '').trim();
    await onCreate({ name: name.trim(), environment, metadata });
    setName('');
    setCreateValues({});
    setBusy(false);
  }

  async function saveEdit() {
    if (!selected) return;
    setBusy(true);
    const metadata: Record<string, string> = {};
    for (const field of productDef.fields) {
      if (field.edit === false || field.secret) continue;
      metadata[field.key] = (editValues[field.key] || '').trim();
    }
    await onSave(selected, metadata);
    setEditing(false);
    setBusy(false);
  }

  async function runLeaf() {
    if (!selected || !editor) return;
    setBusy(true);
    const payload: Record<string, string> = { key: editor.stateKey, ...leafValues };
    const firstValue = editor.fields.map((field) => leafValues[field.key]).find((value) => value) || '';
    payload.value = firstValue || JSON.stringify(leafValues);
    if (leafValues.query) payload.query = leafValues.query;
    if (leafValues.hostname) payload.hostname = leafValues.hostname;
    if (leafValues.url) payload.url = leafValues.url;
    if (editor.action === 'logs' || editor.action === 'metrics') {
      await onAction(selected, editor.action, payload);
    } else if (editor.action === 'attach_hostname') {
      await onAction(selected, 'attach_hostname', { hostname: leafValues.hostname || '' });
    } else if (contract.id === 'webhooks' && activeLeaf === 'events') {
      await onAction(selected, 'test_webhook', { url: leafValues.url || metaText(selected.metadata, 'url') });
    } else if (editor.action === 'list') {
      for (const field of editor.fields) {
        const value = (leafValues[field.key] || '').trim();
        if (!value || field.secret) continue;
        await onAction(selected, 'settings', { key: field.key, value });
      }
    } else {
      await onAction(selected, editor.action, payload);
      for (const field of editor.fields) {
        const value = (leafValues[field.key] || '').trim();
        if (!value || field.secret) continue;
        await onAction(selected, 'settings', { key: field.key, value });
      }
    }
    setBusy(false);
  }

  const stats = [
    { label: product.resourceNoun, value: rows.length },
    { label: 'Recorded', value: recorded, tone: 'good' as const },
    { label: 'Disabled', value: disabled, tone: disabled ? ('warn' as const) : ('default' as const) },
  ];

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={contract.label}
        description={contract.summary}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: `/portal/hub/${contract.group}`, label: contract.group },
          { label: contract.label },
        ]}
        metrics={stats}
        actions={
          <ConsoleBtn onClick={() => onRefresh()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      {contract.existingDesk ? null : (
        <ConsoleTabs
          items={contract.leaves.map((item) => ({
            href: item.href,
            label: item.label,
            active: item.id === activeLeaf,
          }))}
        />
      )}
      <ConsoleDisclosure title="About this desk">
        <p className="text-xs text-text-muted-v4">{product.honesty}</p>
        {backendNote ? <p className="text-xs text-text-muted-v4">{backendNote}</p> : null}
        <p className="text-xs text-text-muted-v4">
          Live sync {live ? 'connected' : 'reconnecting'} · API {contract.api.mode}: {contract.api.list}
        </p>
      </ConsoleDisclosure>

      {activeLeaf === 'overview' ? (
        <ConsoleDisclosure title={product.createTitle}>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="resource-name" className={inputClass} />
            </label>
            {product.fields
              .filter((field) => field.create !== false)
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
        </ConsoleDisclosure>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder={`Search ${contract.label}`}>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClass} aria-label="Filter status">
          <option value="">All statuses</option>
          <option value="recorded">recorded</option>
          <option value="disabled">disabled</option>
        </select>
      </ConsoleToolbar>
      {product.filterKeys.length > 0 ? (
        <ConsoleDisclosure title="More filters">
          <input
            value={fieldFilter}
            onChange={(event) => setFieldFilter(event.target.value)}
            placeholder={`Filter ${product.filterKeys.join(', ')}`}
            className={inputClass}
          />
        </ConsoleDisclosure>
      ) : null}

      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading {contract.label}…</p> : null}
      {!loading && filtered.length === 0 ? <ConsoleEmpty title={`No ${contract.label} records`} hint={product.emptyHint} /> : null}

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
                  <tr key={row.id} className="border-t border-hairline" data-active={selected?.id === row.id || undefined}>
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
                        <ConsoleBtn variant="danger" onClick={() => void onDelete(row)}>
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
                {selected.revision ? ` · rev ${selected.revision}` : ''}
              </p>
              <ConsoleStatStrip
                items={product.columns.slice(0, 4).map((key) => ({
                  label: product.fields.find((field) => field.key === key)?.label || key,
                  value: metaText(selected.metadata, key) || '—',
                }))}
              />
              {contract.id === 'turnstile' && metaText(selected.metadata, 'siteKey') ? (
                <p className="text-xs text-text-muted-v4">Site key {metaText(selected.metadata, 'siteKey')}</p>
              ) : null}
              {contract.id === 'secrets' ? (
                <p className="text-xs text-text-muted-v4">Secret value is write-only after save.</p>
              ) : null}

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
              ) : null}

              {activeLeaf !== 'overview' && editor ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{editor.title}</p>
                  <p className="text-xs text-text-muted-v4">{editor.hint}</p>
                  {editor.fields.map((field) => (
                    <FieldInput
                      key={field.key}
                      field={field}
                      value={leafValues[field.key] || ''}
                      onChange={(value) => setLeafValues((prev) => ({ ...prev, [field.key]: value }))}
                    />
                  ))}
                  <ConsoleBtn variant="primary" onClick={() => void runLeaf()} disabled={busy}>
                    {editor.submitLabel}
                  </ConsoleBtn>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void onAction(selected, selected.status === 'disabled' ? 'enable' : 'disable')}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void onDelete(selected)}>
                  {product.deleteLabel}
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {editor?.showEvents || activeLeaf === 'logs' || activeLeaf === 'events' || activeLeaf === 'metrics' || activeLeaf === 'analytics' ? (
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
