'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, Plus } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { CONTACT } from '@/lib/contact';
import { ticketMatchesQuery, type NormalizedTicket } from '@/lib/support/tickets';

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

const STATUS_FILTERS = ['all', 'open', 'pending', 'answered', 'in_progress', 'resolved', 'closed'] as const;
const PRIORITY_FILTERS = ['all', 'low', 'medium', 'normal', 'high', 'critical', 'urgent'] as const;

function SupportTicketsDesk() {
  const searchParams = useSearchParams();
  const linkedServiceId = String(searchParams.get('service') || '').trim();
  const [tickets, setTickets] = useState<NormalizedTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('all');
  const [priorityFilter, setPriorityFilter] = useState<(typeof PRIORITY_FILTERS)[number]>('all');
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('medium');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [operableOwners, setOperableOwners] = useState<Array<{ ownerId: string; label: string }>>([]);
  const [ownerId, setOwnerId] = useState('');

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/portal/support');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTickets([]);
        setError(apiError(json, 'Support tickets could not be loaded.'));
        return;
      }
      const data = json.data || json;
      setTickets(Array.isArray(data.tickets) ? data.tickets : []);
      const owners = Array.isArray(data.operableOwners) ? data.operableOwners : [];
      setOperableOwners(owners);
      setOwnerId((prev) => {
        if (prev && owners.some((row: { ownerId?: string }) => row.ownerId === prev)) return prev;
        return String(data.defaultOwnerId || owners[0]?.ownerId || '');
      });
    } catch {
      setTickets([]);
      setError('Support tickets could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (!linkedServiceId) return;
    setShowNew(true);
    setTitle((prev) => prev || 'Help with this server');
    setMessage((prev) => prev || `Please help with service ${linkedServiceId}.`);
  }, [linkedServiceId]);

  const visible = useMemo(() => {
    return tickets.filter((ticket) => {
      if (statusFilter !== 'all' && String(ticket.status).toLowerCase() !== statusFilter) return false;
      if (priorityFilter !== 'all' && String(ticket.priority).toLowerCase() !== priorityFilter) return false;
      return ticketMatchesQuery(ticket, search);
    });
  }, [tickets, search, statusFilter, priorityFilter]);

  const openCount = tickets.filter((t) => !['resolved', 'closed'].includes(String(t.status).toLowerCase())).length;

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || message.trim().length < 8) {
      setFormError('Add a short title and a message of at least 8 characters.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const res = await fetch('/api/portal/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          priority,
          ...(ownerId ? { owner_id: ownerId } : {}),
          ...(linkedServiceId ? { service_id: linkedServiceId } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(apiError(body, 'Failed to create ticket. Please try again.'));
        return;
      }
      const created = body?.data?.ticket || body?.ticket;
      setShowNew(false);
      setTitle('');
      setMessage('');
      setPriority('medium');
      await loadTickets();
      if (created?.id) {
        window.location.href = `/portal/support/${created.id}`;
      }
    } catch {
      setFormError('Failed to create ticket. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="console-page space-y-4">
      <ConsolePageHeader
        title="Support"
        description="Open a ticket, follow replies, and keep the conversation on this desk."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'Support' }]}
        metrics={[
          { label: 'Tickets', value: loading ? '—' : tickets.length },
          { label: 'Open', value: loading ? '—' : openCount, tone: openCount ? 'warn' : 'good' },
        ]}
        actions={
          <ConsoleBtn variant="primary" onClick={() => setShowNew((v) => !v)}>
            {showNew ? 'Cancel' : <><Plus className="h-3.5 w-3.5" /> New ticket</>}
          </ConsoleBtn>
        }
      />

      {showNew && (
        <form onSubmit={handleCreateTicket} className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-text-primary-v4">New ticket</h2>
          {formError ? <p className="text-xs text-red-400">{formError}</p> : null}
          {operableOwners.length > 1 ? (
            <label className="block text-xs text-text-secondary-v4">
              Account
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink-surface-2 px-3 py-2 text-sm text-text-primary-v4 outline-none focus:border-signal"
              >
                {operableOwners.map((owner) => (
                  <option key={owner.ownerId} value={owner.ownerId}>{owner.label}</option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-xs text-text-secondary-v4">
              Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink-surface-2 px-3 py-2 text-sm text-text-primary-v4 outline-none focus:border-signal"
                placeholder="Short summary"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink-surface-2 px-3 py-2 text-sm text-text-primary-v4 outline-none focus:border-signal"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>
          </div>
          <label className="block text-xs text-text-secondary-v4">
            Message
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              rows={5}
              className="mt-1 w-full rounded-lg border border-hairline bg-ink-surface-2 px-3 py-2 text-sm text-text-primary-v4 outline-none focus:border-signal resize-y"
              placeholder="What happened, which service, and what you already tried."
            />
          </label>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-text-muted-v4">
              Need a person? {CONTACT.email.support} · {CONTACT.phone.primary}
            </p>
            <ConsoleBtn variant="primary" type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Submit ticket
            </ConsoleBtn>
          </div>
        </form>
      )}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search tickets">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as (typeof STATUS_FILTERS)[number])}
          className="rounded-md border border-hairline bg-ink-surface px-2 py-1.5 text-xs"
        >
          {STATUS_FILTERS.map((status) => (
            <option key={status} value={status}>{status === 'all' ? 'All statuses' : status.replace('_', ' ')}</option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as (typeof PRIORITY_FILTERS)[number])}
          className="rounded-md border border-hairline bg-ink-surface px-2 py-1.5 text-xs"
        >
          {PRIORITY_FILTERS.map((item) => (
            <option key={item} value={item}>{item === 'all' ? 'All priorities' : item}</option>
          ))}
        </select>
      </ConsoleToolbar>

      {loading ? (
        <div className="flex items-center gap-2 py-12 text-xs text-text-muted-v4">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading tickets…
        </div>
      ) : error ? (
        <ConsoleEmpty
          title="Tickets could not be loaded"
          hint={error}
          action={<ConsoleBtn onClick={() => void loadTickets()}>Retry</ConsoleBtn>}
        />
      ) : visible.length === 0 ? (
        <ConsoleEmpty
          title={tickets.length === 0 ? 'No tickets yet' : 'No tickets match these filters'}
          hint={
            tickets.length === 0
              ? `Open a ticket for billing, access, or a service incident. You can also email ${CONTACT.email.support}.`
              : 'Clear search or filters to see the rest of your tickets.'
          }
          action={
            tickets.length === 0 ? (
              <ConsoleBtn variant="primary" onClick={() => setShowNew(true)}>Open a ticket</ConsoleBtn>
            ) : (
              <ConsoleBtn onClick={() => { setSearch(''); setStatusFilter('all'); setPriorityFilter('all'); }}>Clear filters</ConsoleBtn>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-hairline">
          <table className="w-full text-left text-xs">
            <thead className="bg-ink-surface-2 text-text-muted-v4">
              <tr>
                <th className="px-3 py-2 font-medium">Ticket</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Priority</th>
                <th className="px-3 py-2 font-medium">Opened</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {visible.map((ticket) => (
                <tr key={ticket.id} className="border-t border-hairline hover:bg-ink-surface-2">
                  <td className="px-3 py-2">
                    <Link href={`/portal/support/${ticket.id}`} className="font-medium text-text-primary-v4 hover:text-signal">
                      {ticket.title}
                    </Link>
                    <p className="text-[11px] text-text-muted-v4 font-mono">#{ticket.id.slice(0, 8)}</p>
                  </td>
                  <td className="px-3 py-2 capitalize">{String(ticket.status).replace('_', ' ')}</td>
                  <td className="px-3 py-2 capitalize">{ticket.priority}</td>
                  <td className="px-3 py-2 text-text-muted-v4">
                    {ticket.created_at ? new Date(String(ticket.created_at)).toLocaleString() : '—'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Link href={`/portal/support/${ticket.id}`} className="text-signal hover:underline">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[11px] text-text-muted-v4">
        Guides: <Link href="/vaulthost/kb" className="text-signal hover:underline">knowledge base</Link>
      </p>
    </div>
  );
}

export default function SupportTicketsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-text-muted-v4">Loading support…</p>}>
      <SupportTicketsDesk />
    </Suspense>
  );
}
