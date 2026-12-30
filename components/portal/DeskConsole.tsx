'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleDisclosure, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import type { DeskContract, DeskRow } from '@/lib/portal/desk-contract';

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

export function DeskConsole({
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
  onAction: (row: DeskRow, action: string, payload?: Record<string, string>) => Promise<void>;
  onDelete: (row: DeskRow) => Promise<void>;
}) {
  const activeLeaf = leaf || 'overview';
  const leafDef = contract.leaves.find((item) => item.id === activeLeaf) || contract.leaves[0];
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [workflowValue, setWorkflowValue] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.status} ${row.environment || ''}`.toLowerCase().includes(q));
  }, [rows, search]);

  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const disabled = rows.filter((row) => row.status === 'disabled').length;

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const metadata: Record<string, string> = { ...fields };
    await onCreate({ name: name.trim(), environment: environment.trim(), metadata });
    setName('');
    setBusy(false);
  }

  async function runLeaf() {
    if (!selected) return;
    setBusy(true);
    await onAction(selected, leafDef?.action || 'settings', {
      key: leafDef?.id || 'default',
      value: workflowValue,
      query: workflowValue,
      hostname: workflowValue,
      url: workflowValue,
    });
    setBusy(false);
  }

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
        metrics={[
          { label: 'Records', value: rows.length },
          { label: 'Disabled', value: disabled, tone: disabled ? 'warn' : 'default' },
        ]}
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
        <p className="text-xs text-text-muted-v4">{contract.honesty}</p>
        {backendNote ? <p className="text-xs text-text-muted-v4">{backendNote}</p> : null}
        <p className="text-xs text-text-muted-v4">
          Live sync {live ? 'connected' : 'reconnecting'} · API {contract.api.mode}: {contract.api.list}
        </p>
      </ConsoleDisclosure>
      {contract.existingDesk && activeLeaf === 'overview' ? (
        <Link href={contract.href} className="console-btn" data-variant="primary">
          Open full {contract.label} console
        </Link>
      ) : null}
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder={`Filter ${contract.label}`} />
      <ConsoleDisclosure title={`Create ${contract.label}`}>
        <div className="flex flex-wrap gap-2">
          {contract.fields.map((field) =>
            field.key === 'name' ? (
              <input
                key={field.key}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={field.placeholder || field.label}
                className="h-8 rounded border border-hairline bg-background px-2 text-sm"
              />
            ) : field.key === 'environment' ? (
              <input
                key={field.key}
                value={environment}
                onChange={(event) => setEnvironment(event.target.value)}
                placeholder={field.placeholder || field.label}
                className="h-8 rounded border border-hairline bg-background px-2 text-sm"
              />
            ) : (
              <input
                key={field.key}
                value={fields[field.key] || ''}
                onChange={(event) => setFields((prev) => ({ ...prev, [field.key]: event.target.value }))}
                placeholder={field.placeholder || field.label}
                className="h-8 rounded border border-hairline bg-background px-2 text-sm"
              />
            )
          )}
          {!contract.fields.some((field) => field.key === 'name') ? (
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="resource-name"
              className="h-8 rounded border border-hairline bg-background px-2 text-sm"
            />
          ) : null}
          <ConsoleBtn variant="primary" onClick={() => void create()} disabled={busy || !name.trim()}>
            Create
          </ConsoleBtn>
        </div>
      </ConsoleDisclosure>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading {contract.label}…</p> : null}
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty
          title={`No ${contract.label} records`}
          hint="Empty stays empty. Create a record to store it on this account."
        />
      ) : null}
      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
          <div className="space-y-2">
            {filtered.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setSelectedId(row.id)}
                className="w-full rounded border border-hairline p-3 text-left"
                data-active={selected?.id === row.id || undefined}
              >
                <p className="text-sm font-medium">{row.name}</p>
                <p className="text-xs text-text-muted-v4">
                  {row.status}
                  {row.environment ? ` · ${row.environment}` : ''}
                  {row.revision ? ` · rev ${row.revision}` : ''}
                </p>
              </button>
            ))}
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">{selected.status}</p>
              <ConsoleStatStrip
                items={contract.operator.map((label) => ({
                  label,
                  value: String(selected.metadata[label] || selected.metadata[label.toLowerCase()] || '—'),
                }))}
              />
              {activeLeaf !== 'overview' && activeLeaf !== 'records' ? (
                <div className="space-y-2">
                  <input
                    value={workflowValue}
                    onChange={(event) => setWorkflowValue(event.target.value)}
                    placeholder={`${leafDef?.label || 'Workflow'} value`}
                    className="h-8 w-full rounded border border-hairline bg-background px-2 text-sm"
                  />
                  <ConsoleBtn variant="primary" onClick={() => void runLeaf()} disabled={busy}>
                    Run {leafDef?.label || activeLeaf}
                  </ConsoleBtn>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void onAction(selected, selected.status === 'disabled' ? 'enable' : 'disable')}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void onDelete(selected)}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {activeLeaf === 'logs' || activeLeaf === 'events' || activeLeaf === 'metrics' ? (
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
