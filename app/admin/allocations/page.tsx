'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminUserPicker } from '../components/AdminUserPicker';
import { useAdmin } from '../layout-client';
import { usePlatformBus } from '@/hooks/use-platform-bus';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { AdminListToolbar } from '@/components/admin/AdminListToolbar';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';

type Allocation = {
  id: string;
  recipient_user_id: string;
  recipient_kind: string;
  resource_kind: string;
  grant_mode: string;
  quantity: number;
  remaining: number;
  unit: string;
  cycle?: string | null;
  starts_at?: string | null;
  expires_at?: string | null;
  reason: string;
  status: string;
  granted_by_email?: string | null;
  created_at?: string;
};

type AuditEvent = {
  id: string;
  event_type: string;
  reason?: string | null;
  remaining_after?: number | null;
  actor_email?: string | null;
  created_at?: string;
};

export default function AllocationsPage() {
  const context = useAdmin();
  const isMaster = context?.admin?.role === 'master';
  const [rows, setRows] = useState<Allocation[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedQuery = useDebouncedValue(query, 280);
  const [auditId, setAuditId] = useState('');
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [form, setForm] = useState({
    recipientUserId: '',
    recipientKind: 'customer',
    resourceKind: 'credits',
    grantMode: 'one_time',
    quantity: '',
    unit: 'paise',
    cycle: 'monthly',
    startsAt: '',
    expiresAt: '',
    reason: '',
  });

  const load = useCallback(async () => {
    const res = await adminFetch('list-allocations', {
      q: debouncedQuery,
      resourceKind: statusFilter === 'all' ? null : statusFilter,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((json as { error?: string }).error || 'Allocations could not be loaded');
      return;
    }
    setError('');
    setRows(((json as { allocations?: Allocation[] }).allocations || []) as Allocation[]);
  }, [debouncedQuery, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  usePlatformBus((events) => {
    if (events.some((event) => event.channel === 'resource.allocation')) void load();
  });

  async function openAudit(id: string) {
    setAuditId(id);
    const res = await adminFetch('list-allocation-events', { allocationId: id });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Audit could not be loaded');
      setEvents([]);
      return;
    }
    setEvents(((json as { events?: AuditEvent[] }).events || []) as AuditEvent[]);
  }

  async function grant(e: FormEvent) {
    e.preventDefault();
    if (!isMaster) return;
    setBusy(true);
    setMsg('');
    const res = await adminFetch('create-allocation', {
      recipientUserId: form.recipientUserId,
      recipientKind: form.recipientKind,
      resourceKind: form.resourceKind,
      grantMode: form.grantMode,
      quantity: Number(form.quantity),
      unit: form.unit,
      cycle: form.grantMode === 'recurring' ? form.cycle : null,
      startsAt: form.startsAt || null,
      expiresAt: form.expiresAt || null,
      reason: form.reason,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Grant failed');
      return;
    }
    setMsg('Allocation recorded. Live credits, wallet, seats, or API limits update when the grant is active.');
    setForm((prev) => ({ ...prev, quantity: '', reason: '' }));
    await load();
  }

  async function revoke(id: string) {
    if (!isMaster) return;
    const reason = window.prompt('Why are you revoking this allocation?');
    if (!reason) return;
    const res = await adminFetch('revoke-allocation', { allocationId: id, reason });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Revoke failed');
      return;
    }
    await load();
    if (auditId === id) await openAudit(id);
  }

  async function override(id: string, remaining: number) {
    if (!isMaster) return;
    const next = window.prompt('New remaining quantity', String(remaining));
    if (next == null) return;
    const reason = window.prompt('Why is master overriding this allocation?');
    if (!reason) return;
    const res = await adminFetch('override-allocation', { allocationId: id, remaining: Number(next), reason });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Override failed');
      return;
    }
    await load();
    if (auditId === id) await openAudit(id);
  }

  const deskAllocations = useAutoDesk(rows, 'allocations', { source: rows });
  const deskAllocationEvents = useAutoDesk(events, 'allocation-events', { source: events, local: true });
  return (
    <div className="space-y-4 admin-page-enter">
      <ConsolePageHeader
        title="Resource allocations"
        description="Master grants seats, API calls, storage, bandwidth, credits, wallet, IAM, and cloud quota. Every row stores who, what, when, why, and remaining. Staff roles see only their scoped resources."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Allocations' }]}
      />
      {error ? (
        <p className="text-sm text-red-400">
          {error} <button type="button" className="underline" onClick={() => void load()}>Retry</button>
        </p>
      ) : null}
      {msg ? <p className="text-sm">{msg}</p> : null}
      <AdminListToolbar
        query={query}
        onQuery={setQuery}
        status={statusFilter}
        onStatus={setStatusFilter}
        statuses={[
          { value: 'all', label: 'All resources' },
          { value: 'seats', label: 'seats' },
          { value: 'api_calls', label: 'api_calls' },
          { value: 'storage', label: 'storage' },
          { value: 'bandwidth', label: 'bandwidth' },
          { value: 'credits', label: 'credits' },
          { value: 'wallet', label: 'wallet' },
          { value: 'iam', label: 'iam' },
          { value: 'cloud', label: 'cloud' },
        ]}
        onClear={() => {
          setQuery('');
          setStatusFilter('all');
        }}
        resultCount={rows.length}
      />
      {isMaster ? (
        <form onSubmit={(e) => void grant(e)} className="rounded-lg border border-border p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <AdminUserPicker value={form.recipientUserId} onChange={(id) => setForm({ ...form, recipientUserId: id })} placeholder="Recipient email or UUID" />
          </div>
          <label className="text-xs space-y-1"><span>Recipient kind</span>
            <select className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.recipientKind} onChange={(e) => setForm({ ...form, recipientKind: e.target.value })}>
              <option value="customer">customer</option>
              <option value="staff">staff</option>
            </select>
          </label>
          <label className="text-xs space-y-1"><span>Resource</span>
            <select className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.resourceKind} onChange={(e) => setForm({ ...form, resourceKind: e.target.value, unit: e.target.value === 'credits' || e.target.value === 'wallet' ? 'paise' : 'count' })}>
              {['seats', 'api_calls', 'storage', 'bandwidth', 'credits', 'wallet', 'iam', 'cloud'].map((kind) => <option key={kind} value={kind}>{kind}</option>)}
            </select>
          </label>
          <label className="text-xs space-y-1"><span>How</span>
            <select className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.grantMode} onChange={(e) => setForm({ ...form, grantMode: e.target.value })}>
              <option value="one_time">one-time grant</option>
              <option value="recurring">recurring allowance</option>
              <option value="payg">pay-as-you-go</option>
            </select>
          </label>
          <label className="text-xs space-y-1"><span>Quantity</span><input required className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
          <label className="text-xs space-y-1"><span>Unit</span><input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></label>
          <label className="text-xs space-y-1"><span>Cycle</span>
            <select className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.cycle} onChange={(e) => setForm({ ...form, cycle: e.target.value })}>
              <option value="monthly">monthly</option>
              <option value="annual">annual</option>
            </select>
          </label>
          <label className="text-xs space-y-1"><span>Starts at</span><input type="datetime-local" className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></label>
          <label className="text-xs space-y-1"><span>Expires at</span><input type="datetime-local" className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} /></label>
          <label className="text-xs space-y-1 sm:col-span-2 lg:col-span-3"><span>Why (required)</span><input required minLength={3} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></label>
          <button type="submit" disabled={busy || !form.recipientUserId} className="rounded-md bg-primary text-primary-foreground px-3 py-2 text-sm disabled:opacity-50">Grant allocation</button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Your role can inspect scoped allocations. Only master can grant, override, or revoke.</p>
      )}
      <div className="overflow-x-auto rounded-lg border border-border">
        <AutoToolbar desk={deskAllocations} noSearch />
        <table className="w-full text-sm">
          <thead className="bg-muted/30 text-left">
            <tr>
              <th className="p-2">Recipient</th>
              <th className="p-2">Resource</th>
              <th className="p-2">How</th>
              <th className="p-2">Remaining</th>
              <th className="p-2">When</th>
              <th className="p-2">Why</th>
              <th className="p-2">Status</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {deskAllocations.visible.map((row) => (
              <tr key={row.id} className="border-t border-border admin-row-enter">
                <td className="p-2 font-mono text-xs">{row.recipient_user_id.slice(0, 8)} · {row.recipient_kind}</td>
                <td className="p-2">{row.resource_kind}</td>
                <td className="p-2">{row.grant_mode}{row.cycle ? ` · ${row.cycle}` : ''}</td>
                <td className="p-2">{row.remaining} / {row.quantity} {row.unit}</td>
                <td className="p-2 text-xs">{row.starts_at ? String(row.starts_at).slice(0, 16) : '—'} → {row.expires_at ? String(row.expires_at).slice(0, 16) : 'open'}</td>
                <td className="p-2 text-xs">{row.reason}</td>
                <td className="p-2">{row.status}</td>
                <td className="p-2 whitespace-nowrap">
                  <button type="button" className="text-xs underline mr-2" onClick={() => void openAudit(row.id)}>Audit</button>
                  {isMaster && row.status !== 'revoked' ? (
                    <>
                      <button type="button" className="text-xs underline mr-2" onClick={() => void override(row.id, Number(row.remaining))}>Override</button>
                      <button type="button" className="text-xs underline text-red-400" onClick={() => void revoke(row.id)}>Revoke</button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
            {!rows.length ? <tr><td className="p-3 text-muted-foreground" colSpan={8}>No allocations in your scope.</td></tr> : null}
          </tbody>
        </table>
        <DeskPager desk={deskAllocations} />
      </div>
      {auditId ? (
        <section className="rounded-lg border border-border p-4 space-y-2 admin-drawer">
          <div className="flex justify-between">
            <h2 className="text-sm font-semibold">Allocation audit</h2>
            <button type="button" className="text-xs underline" onClick={() => { setAuditId(''); setEvents([]); }}>Close</button>
          </div>
          <AutoToolbar desk={deskAllocationEvents}><a href="/admin/logs/?source=allocations&range=all" className="text-[12px] text-primary hover:underline">Full history in Logs</a></AutoToolbar>
          {events.length ? deskAllocationEvents.visible.map((event) => (
            <p key={event.id} className="text-xs text-muted-foreground">
              {String(event.created_at || '').slice(0, 19)} · {event.event_type} · remaining {event.remaining_after ?? '—'} · {event.actor_email || 'system'} · {event.reason || ''}
            </p>
          )) : <p className="text-xs text-muted-foreground">No audit events yet.</p>}
          <DeskPager desk={deskAllocationEvents} />
        </section>
      ) : null}
    </div>
  );
}
