'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { ENTERPRISE_DESKS, type EnterpriseKind } from '@/lib/portal/enterprise';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { deskComms } from '@/lib/portal/desk-comms';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const DESK_WORKFLOW_ID = 'ent-config';

const KIND_DESK: Record<EnterpriseKind, string> = {
  zt: 'ent-zt',
  rules: 'ent-rules',
  network: 'ent-network',
  sla: 'ent-sla',
  audit: 'ent-audit',
  support: 'ent-support',
  config: 'ent-config',
};

const RECORD_KINDS = new Set<EnterpriseKind>(['zt', 'rules', 'network', 'config']);
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function payloadText(record: Record<string, unknown>, key: string): string {
  const payload = asRecord(record.payload);
  const value = payload[key] ?? record[key];
  if (value == null || value === '') return '';
  return String(value);
}

export function EnterpriseDesk({ kind, leaf }: { kind: EnterpriseKind; leaf?: string }) {
  const desk = ENTERPRISE_DESKS.find((item) => item.kind === kind);
  const service = catalogServiceById(KIND_DESK[kind]);
  const plan = service ? deskComms(service) : null;
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [enterprise, setEnterprise] = useState<boolean | null>(null);
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  const [name, setName] = useState('');
  const [fieldA, setFieldA] = useState('');
  const [fieldB, setFieldB] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editA, setEditA] = useState('');
  const [editB, setEditB] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const fieldKeys =
    kind === 'zt'
      ? (['policy', 'sessions'] as const)
      : kind === 'rules'
        ? (['match', 'action'] as const)
        : kind === 'network'
          ? (['site', 'hostname'] as const)
          : (['key', 'value'] as const);

  const load = useCallback(async () => {
    if (!plan) return;
    setLoading(true);
    const gatePath = plan.fetch[0]?.path || '/api/portal/enterprise';
    const gate = await fetch(gatePath, { cache: 'no-store' });
    const gateJson = await gate.json().catch(() => null);
    if (!gate.ok && gate.status !== 403) {
      setError(apiErrorMessage(gateJson, 'Enterprise access could not be loaded.'));
      setLoading(false);
      return;
    }
    const open = Boolean(gateJson?.data?.enterprise);
    setEnterprise(open);
    if (!open) {
      setRecords([]);
      setTickets([]);
      setEvents([]);
      setError(null);
      setLoading(false);
      return;
    }
    const res = await fetch(plan.api.list, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'This enterprise desk could not be loaded.'));
      setLoading(false);
      return;
    }
    setError(null);
    setRecords((json?.data?.records || []) as Array<Record<string, unknown>>);
    setTickets((json?.data?.tickets || []) as Array<Record<string, unknown>>);
    setEvents((json?.data?.events || []) as Array<Record<string, unknown>>);
    if (kind === 'support' || kind === 'sla') {
      const fromDesk = json?.data?.tickets;
      if (Array.isArray(fromDesk) && fromDesk.length > 0) {
        setTickets(fromDesk as Array<Record<string, unknown>>);
      } else if (kind === 'support') {
        const support = await fetch('/api/portal/support', { cache: 'no-store' });
        const supportJson = await support.json().catch(() => null);
        const rows = supportJson?.data?.tickets || supportJson?.tickets || [];
        setTickets(Array.isArray(rows) ? rows : []);
      }
    }
    setLoading(false);
  }, [kind, plan]);

  const { live } = useDeskSync({ path: desk?.href || '/portal/enterprise', onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((record) => {
      if (statusFilter && String(record.status || '') !== statusFilter) return false;
      if (!q) return true;
      return `${record.name || ''} ${record.status || ''} ${JSON.stringify(record.payload || {})}`.toLowerCase().includes(q);
    });
  }, [records, search, statusFilter]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((ticket) => `${ticket.subject || ''} ${ticket.title || ''} ${ticket.status || ''} ${ticket.priority || ''}`.toLowerCase().includes(q));
  }, [tickets, search]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return events;
    return events.filter((event) => `${event.action || ''} ${event.stage || ''} ${event.kind || ''} ${event.detail || ''} ${event.note || ''}`.toLowerCase().includes(q));
  }, [events, search]);

  const selected = filteredRecords.find((record) => String(record.id) === selectedId) || filteredRecords[0] || null;

  useEffect(() => {
    if (!selected) {
      setEditA('');
      setEditB('');
      return;
    }
    setEditA(payloadText(selected, fieldKeys[0]));
    setEditB(payloadText(selected, fieldKeys[1]));
  }, [selected, fieldKeys]);

  if (!desk || !service || !plan) {
    return <ConsoleEmpty title="Unknown enterprise desk" hint="That enterprise page is not on this portal." />;
  }
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this enterprise desk." />;
  }
  if (enterprise === false) {
    return (
      <ConsoleEmpty
        title="Enterprise portal is closed"
        hint="These desks open after an enterprise-tier plan is recorded on this account. The standard catalog stays available."
      />
    );
  }

  const writableRecords = RECORD_KINDS.has(kind);
  const showRecords = writableRecords && (activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'settings');
  const showRecordEvents = writableRecords && activeLeaf === 'events';
  const showSla = kind === 'sla';
  const showAudit = kind === 'audit';
  const showSupport = kind === 'support';

  async function create() {
    if (!plan || !writableRecords) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    setBusy(true);
    const payload: Record<string, string> = {};
    if (fieldA.trim()) payload[fieldKeys[0]] = fieldA.trim();
    if (fieldB.trim()) payload[fieldKeys[1]] = fieldB.trim();
    const res = await fetch(plan.api.create, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, name: trimmed, payload }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The record was not saved.'));
      return;
    }
    setName('');
    setFieldA('');
    setFieldB('');
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    setBusy(true);
    const res = await fetch('/api/portal/enterprise', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: String(selected.id),
        payload: { [fieldKeys[0]]: editA.trim(), [fieldKeys[1]]: editB.trim() },
      }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The record was not updated.'));
    await load();
  }

  async function setStatus(id: string, status: string) {
    setBusy(true);
    const res = await fetch('/api/portal/enterprise', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The record was not updated.'));
    await load();
  }

  async function remove(id: string) {
    setBusy(true);
    const res = await fetch(`/api/portal/enterprise?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The record was not deleted.'));
    await load();
  }

  async function exportAudit() {
    setBusy(true);
    const res = await fetch('/api/portal/enterprise', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'audit', action: 'export' }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The export was not created.'));
      return;
    }
    const blob = new Blob([JSON.stringify(json?.data?.exported || [], null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'enterprise-audit.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function raisePriority(ticketId: string) {
    setBusy(true);
    const res = await fetch('/api/portal/enterprise', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'support', action: 'priority', ticketId }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'Ticket priority was not updated.'));
      return;
    }
    await load();
  }

  const metrics =
    kind === 'sla' || kind === 'support'
      ? tickets.length
      : kind === 'audit'
        ? events.length
        : records.length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={desk.label}
        description={plan.honesty}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/enterprise', label: 'Enterprise' },
          { label: desk.label },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      {leaves.length > 0 ? (
        <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      ) : null}
      <ProviderStatusBanner
        connected={enterprise === true}
        provider="Enterprise entitlement"
        detail={enterprise ? 'Enterprise desks are open on this account.' : 'Checking the enterprise gate.'}
      />
      <DeskWorkflow deskId={KIND_DESK[kind] || DESK_WORKFLOW_ID} leaf={activeLeaf} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label={kind === 'audit' ? 'Events' : kind === 'sla' || kind === 'support' ? 'Tickets' : 'Records'} value={loading ? null : metrics} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
        <HonestMeter label="Gate" value={enterprise ? 'open' : loading ? null : 'closed'} />
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading || (enterprise === null && !error) ? <p className="text-sm text-text-muted-v4">Loading enterprise desk…</p> : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter enterprise desk">
        {writableRecords ? (
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClass} aria-label="Filter status">
            <option value="">All statuses</option>
            <option value="recorded">recorded</option>
            <option value="disabled">disabled</option>
          </select>
        ) : null}
      </ConsoleToolbar>

      {showSla ? (
        filteredTickets.length === 0 && !loading ? (
          <ConsoleEmpty title="No SLA rows" hint="Empty stays empty until this account has support tickets." />
        ) : (
          <ul className="space-y-2">
            {filteredTickets.map((ticket) => (
              <li key={String(ticket.id)} className="rounded border border-hairline p-3 text-sm">
                {String(ticket.subject || ticket.title || ticket.id)} · {String(ticket.priority || 'medium')} · first response{' '}
                {String(ticket.first_response_at || 'pending')} · resolved {String(ticket.resolved_at || 'open')}
              </li>
            ))}
          </ul>
        )
      ) : null}

      {showAudit ? (
        <div className="space-y-2">
          <ConsoleBtn onClick={() => void exportAudit()} disabled={busy}>
            Export audit JSON
          </ConsoleBtn>
          {filteredEvents.length === 0 && !loading ? <ConsoleEmpty title="No audit rows" hint="Empty stays empty until a desk writes a change." /> : null}
          {filteredEvents.map((event) => (
            <div key={String(event.id)} className="rounded border border-hairline p-3 text-sm">
              {String(event.action || event.stage || event.kind)} · {String(event.detail || event.note || '')} · {String(event.created_at || '')}
            </div>
          ))}
        </div>
      ) : null}

      {showSupport ? (
        <div className="space-y-2">
          <p className="text-sm text-text-muted-v4">Raise an existing ticket to urgent priority.</p>
          {filteredTickets.length === 0 && !loading ? (
            <ConsoleEmpty title="No tickets" hint="Empty stays empty until this account opens a support ticket." />
          ) : (
            filteredTickets.map((ticket) => (
              <div key={String(ticket.id)} className="flex items-center justify-between rounded border border-hairline p-3 text-sm">
                <span>
                  {String(ticket.subject || ticket.title || ticket.id)} · {String(ticket.priority || 'medium')} · {String(ticket.status || '')}
                </span>
                <ConsoleBtn onClick={() => void raisePriority(String(ticket.id))} disabled={busy}>
                  Mark urgent
                </ConsoleBtn>
              </div>
            ))
          )}
        </div>
      ) : null}

      {showRecordEvents ? (
        <ConsoleEmpty title="No enterprise events" hint="Empty stays empty until this desk writes a change." />
      ) : null}

      {showRecords ? (
        <>
          {activeLeaf !== 'settings' ? (
            <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="enterprise-record" className={inputClass} />
              <input value={fieldA} onChange={(event) => setFieldA(event.target.value)} placeholder={fieldKeys[0]} className={inputClass} />
              <input value={fieldB} onChange={(event) => setFieldB(event.target.value)} placeholder={fieldKeys[1]} className={inputClass} />
              <ConsoleBtn variant="primary" onClick={() => void create()} disabled={busy || !name.trim()}>
                Create
              </ConsoleBtn>
            </div>
          ) : null}
          {filteredRecords.length === 0 && !loading ? (
            <ConsoleEmpty title="No enterprise records" hint="Empty stays empty. Create a record to store it on this account." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,22rem)]">
              <div className="space-y-2">
                {filteredRecords.map((record) => (
                  <div key={String(record.id)} className="flex flex-wrap items-center gap-2 rounded border border-hairline p-3 text-sm">
                    <button type="button" className="min-w-0 flex-1 text-left font-medium underline" onClick={() => setSelectedId(String(record.id))}>
                      {String(record.name)} · {String(record.status)} · rev {String(record.revision || 1)}
                    </button>
                    <ConsoleBtn onClick={() => void setStatus(String(record.id), String(record.status) === 'disabled' ? 'recorded' : 'disabled')} disabled={busy}>
                      {String(record.status) === 'disabled' ? 'Enable' : 'Disable'}
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" onClick={() => void remove(String(record.id))} disabled={busy}>
                      Delete
                    </ConsoleBtn>
                  </div>
                ))}
              </div>
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{String(selected.name)}</p>
                  <p className="text-xs text-text-muted-v4">{String(selected.status)}</p>
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    {fieldKeys[0]}
                    <input value={editA} onChange={(event) => setEditA(event.target.value)} className={inputClass} />
                  </label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    {fieldKeys[1]}
                    <input value={editB} onChange={(event) => setEditB(event.target.value)} className={inputClass} />
                  </label>
                  <ConsoleBtn variant="primary" onClick={() => void saveSelected()} disabled={busy}>
                    Save record
                  </ConsoleBtn>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
