'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { deskContractById } from '@/lib/portal/desk-contract';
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

const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[8rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm';

export type CatalogDeskField = {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'select' | 'url';
  options?: string[];
  placeholder?: string;
};

export type CatalogRecordDeskConfig = {
  kind: string;
  honesty: string;
  provider: string;
  providerDetail: string;
  resourceNoun: string;
  createTitle: string;
  emptyTitle: string;
  emptyHint: string;
  recordsTitle: string;
  recordsHint: string;
  settingsTitle: string;
  settingsHint: string;
  eventsTitle: string;
  eventsHint: string;
  columns: Array<{ key: string; label: string }>;
  createFields: CatalogDeskField[];
  recordFields: CatalogDeskField[];
  settingsFields: CatalogDeskField[];
  deleteLabel?: string;
  extraCreateMeta?: (values: Record<string, string>) => Record<string, string>;
  afterRecordSave?: (values: Record<string, string>) => Record<string, string>;
  preview?: (row: CatalogResource) => ReactNode;
};

const RECORD_LEAVES = new Set([
  'records',
  'snippets',
  'body',
  'lists',
  'items',
  'entries',
  'rulesets',
  'rules',
  'templates',
  'endpoints',
  'destinations',
  'display',
  'hostnames',
]);
const EVENT_LEAVES = new Set(['events', 'deliveries', 'jobs']);

function isRecordLeaf(leaf: string): boolean {
  return RECORD_LEAVES.has(leaf);
}

function isEventLeaf(leaf: string): boolean {
  return EVENT_LEAVES.has(leaf);
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: CatalogDeskField;
  value: string;
  onChange: (value: string) => void;
}) {
  if (field.type === 'textarea') {
    return (
      <label className="grid gap-1 text-xs text-text-muted-v4">
        {field.label}
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          className={areaClass}
        />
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
        type={field.type === 'url' ? 'url' : 'text'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder || field.label}
        className={inputClass}
      />
    </label>
  );
}

function valuesFrom(fields: CatalogDeskField[], row: CatalogResource | null): Record<string, string> {
  const next: Record<string, string> = {};
  for (const field of fields) next[field.key] = row ? metaText(row.metadata, field.key) : '';
  return next;
}

async function saveFields(kind: string, id: string, fields: Record<string, string>): Promise<string | null> {
  for (const [key, value] of Object.entries(fields)) {
    const result = await catalogAction(kind, id, 'settings', { key, value });
    if (result.error) return result.error;
  }
  return null;
}

export function CatalogRecordDesk({ leaf, config }: { leaf?: string; config: CatalogRecordDeskConfig }) {
  const service = catalogServiceById(config.kind);
  const contract = deskContractById(config.kind);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const knownLeaf = activeLeaf === 'overview' || leaves.some((item) => item.id === activeLeaf);
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [createValues, setCreateValues] = useState<Record<string, string>>({});
  const [recordValues, setRecordValues] = useState<Record<string, string>>({});
  const [settingsValues, setSettingsValues] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const catalog = await listCatalog(config.kind);
    if (catalog.error) {
      setError(catalog.error);
    } else {
      setError(null);
      setRows(catalog.rows);
      setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    }
    setLoading(false);
  }, [config.kind]);

  const { live } = useDeskSync({ path: service?.href || `/portal/desk/${config.kind}`, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () =>
      rows.filter((row) =>
        matchesQuery(`${row.name} ${row.status} ${Object.values(row.metadata || {}).join(' ')}`, search),
      ),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    setRecordValues(valuesFrom(config.recordFields, selected));
    setSettingsValues(valuesFrom(config.settingsFields, selected));
    // Field lists are desk constants. Re-sync when the selected record changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const loadEvents = useCallback(async () => {
    if (!selected) {
      setEvents([]);
      return;
    }
    const result = await catalogAction(config.kind, selected.id, 'logs');
    if (result.error) setError(result.error);
    setEvents(result.events);
  }, [config.kind, selected]);

  useEffect(() => {
    if (isEventLeaf(activeLeaf) || activeLeaf === 'overview') void loadEvents();
  }, [activeLeaf, loadEvents]);

  if (!service || !contract) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (!knownLeaf) {
    return <ConsoleEmpty title="Unknown leaf" hint={`That sub-page is not on ${service.label}. Use the desk tabs to open a listed leaf.`} />;
  }

  const initialLoading = loading && rows.length === 0 && !error;
  const recorded = rows.filter((row) => row.status !== 'disabled').length;
  const disabled = rows.filter((row) => row.status === 'disabled').length;
  const showCreate = activeLeaf === 'overview' || isRecordLeaf(activeLeaf);
  const deleteLabel = config.deleteLabel || 'Delete';

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const metadata = { ...createValues, ...(config.extraCreateMeta?.(createValues) || {}) };
    const created = await createCatalog({ kind: config.kind, name: name.trim(), metadata });
    setBusy(false);
    if (created.error) {
      setError(created.error);
      return;
    }
    setName('');
    setCreateValues({});
    setNotice(`${config.resourceNoun} saved.`);
    await load();
  }

  async function saveRecord() {
    if (!selected) return;
    setBusy(true);
    const payload = { ...recordValues, ...(config.afterRecordSave?.(recordValues) || {}) };
    const saved = await saveFields(config.kind, selected.id, payload);
    setBusy(false);
    if (saved) setError(saved);
    else setNotice(`${config.recordsTitle} saved.`);
    await load();
  }

  async function saveSettings() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveFields(config.kind, selected.id, settingsValues);
    setBusy(false);
    if (saved) setError(saved);
    else setNotice('Settings saved.');
    await load();
  }

  async function toggle(row: CatalogResource) {
    setBusy(true);
    const result = await catalogAction(config.kind, row.id, row.status === 'disabled' ? 'enable' : 'disable');
    setBusy(false);
    if (result.error) setError(result.error);
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete ${config.resourceNoun} ${row.name}?`)) return;
    setBusy(true);
    const result = await deleteCatalog(row.id);
    setBusy(false);
    if (result.error) setError(result.error);
    else setNotice(`${config.resourceNoun} deleted.`);
    await load();
  }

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
      <ProviderStatusBanner connected={false} provider={config.provider} detail={config.providerDetail} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label={config.resourceNoun} value={loading && rows.length === 0 ? null : rows.length} />
        <HonestMeter label="Recorded" value={loading && rows.length === 0 ? null : recorded} />
        <HonestMeter label="Disabled" value={loading && rows.length === 0 ? null : disabled} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'}. {config.honesty}
      </p>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {initialLoading ? <LeafLoadingPanel label={`${service.label} · ${leaves.find((item) => item.id === activeLeaf)?.label || activeLeaf}`} /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing {service.label}…</p> : null}

      {!initialLoading ? (
        <>
          {showCreate ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{config.createTitle}</p>
              <div className="grid gap-2 md:grid-cols-2">
                <label className="grid gap-1 text-xs text-text-muted-v4">
                  Name
                  <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
                </label>
                {config.createFields.map((field) => (
                  <FieldInput
                    key={field.key}
                    field={field}
                    value={createValues[field.key] || ''}
                    onChange={(value) => setCreateValues((prev) => ({ ...prev, [field.key]: value }))}
                  />
                ))}
              </div>
              <ConsoleBtn variant="primary" onClick={() => void create()} disabled={busy || !name.trim()}>
                Save {config.resourceNoun}
              </ConsoleBtn>
            </div>
          ) : null}

          {!isEventLeaf(activeLeaf) ? (
            <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder={`Search ${service.label}`} />
          ) : null}

          {!isEventLeaf(activeLeaf) && !loading && filtered.length === 0 ? (
            <ConsoleEmpty title={config.emptyTitle} hint={config.emptyHint} />
          ) : null}

          {!isEventLeaf(activeLeaf) && filtered.length > 0 ? (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,24rem)]">
              <div className="overflow-x-auto rounded border border-hairline">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-text-muted-v4">
                    <tr>
                      <th className="p-2">Name</th>
                      {config.columns.map((column) => (
                        <th key={column.key} className="p-2">
                          {column.label}
                        </th>
                      ))}
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row) => (
                      <tr
                        key={row.id}
                        className="border-t border-hairline cursor-pointer"
                        onClick={() => setSelectedId(row.id)}
                      >
                        <td className="p-2 font-medium">{row.name}</td>
                        {config.columns.map((column) => (
                          <td key={column.key} className="p-2 text-text-muted-v4">
                            {metaText(row.metadata, column.key, '—')}
                          </td>
                        ))}
                        <td className="p-2">{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {selected ? (
                <div className="space-y-3 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  <p className="text-xs text-text-muted-v4">{selected.status}</p>
                  {config.preview ? config.preview(selected) : null}
                  {isRecordLeaf(activeLeaf) || activeLeaf === 'overview' ? (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">{config.recordsTitle}</p>
                      <p className="text-xs text-text-muted-v4">{config.recordsHint}</p>
                      {config.recordFields.map((field) => (
                        <FieldInput
                          key={field.key}
                          field={field}
                          value={recordValues[field.key] || ''}
                          onChange={(value) => setRecordValues((prev) => ({ ...prev, [field.key]: value }))}
                        />
                      ))}
                      <ConsoleBtn variant="primary" onClick={() => void saveRecord()} disabled={busy}>
                        Save {config.recordsTitle.toLowerCase()}
                      </ConsoleBtn>
                    </div>
                  ) : null}
                  {activeLeaf === 'settings' ? (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">{config.settingsTitle}</p>
                      <p className="text-xs text-text-muted-v4">{config.settingsHint}</p>
                      {config.settingsFields.map((field) => (
                        <FieldInput
                          key={field.key}
                          field={field}
                          value={settingsValues[field.key] || ''}
                          onChange={(value) => setSettingsValues((prev) => ({ ...prev, [field.key]: value }))}
                        />
                      ))}
                      <ConsoleBtn variant="primary" onClick={() => void saveSettings()} disabled={busy}>
                        Save settings
                      </ConsoleBtn>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn onClick={() => void toggle(selected)} disabled={busy}>
                      {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" onClick={() => void remove(selected)} disabled={busy}>
                      {deleteLabel}
                    </ConsoleBtn>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {isEventLeaf(activeLeaf) || activeLeaf === 'overview' ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">{config.eventsTitle}</p>
              {isEventLeaf(activeLeaf) && !selected ? (
                <ConsoleEmpty title="No record selected" hint={config.emptyHint} />
              ) : events.length === 0 ? (
                <ConsoleEmpty title="No events yet" hint={config.eventsHint} />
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
