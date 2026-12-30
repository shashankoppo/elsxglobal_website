'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ENTERPRISE_DESKS, type EnterpriseKind } from '@/lib/portal/enterprise';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { deskComms, deskCreateBody } from '@/lib/portal/desk-comms';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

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
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
    if (kind === 'support') {
      const fromDesk = json?.data?.tickets;
      if (Array.isArray(fromDesk) && fromDesk.length > 0) {
        setTickets(fromDesk as Array<Record<string, unknown>>);
      } else {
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((record) => `${record.name || ''} ${record.status || ''}`.toLowerCase().includes(q));
  }, [records, search]);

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
  const showRecords = writableRecords && (activeLeaf === 'overview' || activeLeaf === 'records');
  const showRecordEvents = writableRecords && activeLeaf === 'events';
  const showSla = kind === 'sla' && (activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'events');
  const showAudit = kind === 'audit' && (activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'events');
  const showSupport = kind === 'support' && (activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'events');
  const showSettings = activeLeaf === 'settings';

  async function create() {
    if (!plan || !writableRecords) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const res = await fetch(plan.api.create, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskCreateBody(plan, { name: trimmed, environment: '', metadata: {} })),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The record was not saved.'));
      return;
    }
    setName('');
    await load();
  }

  async function setStatus(id: string, status: string) {
    if (!plan || !writableRecords) return;
    const res = await fetch(plan.api.action, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The record was not updated.'));
    }
    await load();
  }

  async function remove(id: string) {
    if (!plan || !writableRecords) return;
    const res = await fetch(`${plan.api.remove}?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The record was not deleted.'));
    }
    await load();
  }

  async function exportAudit() {
    if (!plan) return;
    const res = await fetch(plan.api.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'audit', action: 'export' }),
    });
    const json = await res.json().catch(() => null);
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
    if (!plan) return;
    const res = await fetch(plan.api.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'support', action: 'priority', ticketId }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'Ticket priority was not updated.'));
      return;
    }
    await load();
  }

  const metrics =
    kind === 'sla' || kind === 'support'
      ? [{ label: 'Tickets', value: tickets.length }]
      : kind === 'audit'
        ? [{ label: 'Events', value: events.length }]
        : [{ label: 'Records', value: records.length }];

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={desk.label}
        description={plan.honesty}
        metrics={metrics}
      />
      {leaves.length > 0 ? (
        <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      ) : null}
      <p className="text-xs text-text-muted-v4">{live ? 'Live sync connected.' : 'Live sync reconnecting.'} Empty stays empty.</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading || (enterprise === null && !error) ? <p className="text-sm text-text-muted-v4">Loading enterprise desk…</p> : null}
      {showSettings ? (
        <ConsoleEmpty
          title="Enterprise settings stay on this account"
          hint={`${plan.honesty} Writes on this desk follow the desk contract. Empty stays empty.`}
        />
      ) : null}
      {showRecordEvents ? (
        <ConsoleEmpty title="No enterprise events" hint="Empty stays empty until this desk writes a change." />
      ) : null}
      {showSla ? (
        tickets.length === 0 && !loading ? (
          <ConsoleEmpty title="No SLA rows" hint="Empty stays empty until this account has support tickets." />
        ) : (
          <ul className="space-y-2">
            {tickets.map((ticket) => (
              <li key={String(ticket.id)} className="rounded border border-hairline p-3 text-sm">
                {String(ticket.subject || ticket.title || ticket.id)} · {String(ticket.priority || 'medium')} · first response {String(ticket.first_response_at || 'pending')}
              </li>
            ))}
          </ul>
        )
      ) : null}
      {showAudit ? (
        <div className="space-y-2">
          <ConsoleBtn onClick={() => void exportAudit()}>Export audit JSON</ConsoleBtn>
          {events.length === 0 && !loading ? <ConsoleEmpty title="No audit rows" hint="Empty stays empty until a desk writes a change." /> : null}
          {events.map((event) => (
            <div key={String(event.id)} className="rounded border border-hairline p-3 text-sm">
              {String(event.action || event.stage || event.kind)} · {String(event.created_at || '')}
            </div>
          ))}
        </div>
      ) : null}
      {showSupport ? (
        <div className="space-y-2">
          <p className="text-sm text-text-muted-v4">Raise an existing ticket to urgent priority.</p>
          {tickets.length === 0 && !loading ? (
            <ConsoleEmpty title="No tickets" hint="Empty stays empty until this account opens a support ticket." />
          ) : (
            tickets.map((ticket) => (
              <div key={String(ticket.id)} className="rounded border border-hairline p-3 flex items-center justify-between text-sm">
                <span>
                  {String(ticket.subject || ticket.title || ticket.id)} · {String(ticket.priority || 'medium')}
                </span>
                <ConsoleBtn onClick={() => void raisePriority(String(ticket.id))}>Mark urgent</ConsoleBtn>
              </div>
            ))
          )}
        </div>
      ) : null}
      {showRecords ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter enterprise records">
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="enterprise-record" className="h-8 rounded border border-hairline bg-background px-2 text-sm" />
            <ConsoleBtn variant="primary" onClick={() => void create()}>Create</ConsoleBtn>
          </ConsoleToolbar>
          {filtered.length === 0 && !loading ? (
            <ConsoleEmpty title="No enterprise records" hint="Empty stays empty. Create a record to store it on this account." />
          ) : (
            filtered.map((record) => (
              <div key={String(record.id)} className="rounded border border-hairline p-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">
                  {String(record.name)} · {String(record.status)} · rev {String(record.revision || 1)}
                </span>
                <ConsoleBtn onClick={() => void setStatus(String(record.id), String(record.status) === 'disabled' ? 'recorded' : 'disabled')}>
                  {String(record.status) === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove(String(record.id))}>Delete</ConsoleBtn>
              </div>
            ))
          )}
        </>
      ) : null}
    </div>
  );
}
