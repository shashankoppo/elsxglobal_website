'use client';

import { useEffect, useState } from 'react';

type Seat = { id: string; user_id: string; email?: string | null; role: string; status?: string; created_at: string };
type PendingInvite = { id: string; owner_id: string; owner_email?: string | null; role: string; status?: string };

const ROLES = ['viewer', 'billing', 'operator'] as const;

export default function CompanySeatsPage() {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<(typeof ROLES)[number]>('viewer');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState('');

  async function load() {
    const res = await fetch('/api/portal/company');
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Could not load seats');
      return;
    }
    setSeats(json.seats || []);
    setPendingInvites(json.pendingInvites || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function addSeat(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/portal/company', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role }),
    });
    const json = await res.json().catch(() => ({}));
    setMsg(json.message || json.error || 'Could not save the seat');
    if (res.ok) {
      setEmail('');
      await load();
    }
  }

  async function changeRole(seat: Seat, nextRole: string) {
    setBusyId(seat.id);
    const res = await fetch('/api/portal/company', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: seat.id, role: nextRole }),
    });
    const json = await res.json().catch(() => ({}));
    setBusyId('');
    setMsg(json.error || (res.ok ? 'Seat role updated.' : 'Could not change the role'));
    if (res.ok) await load();
  }

  async function removeSeat(seat: Seat) {
    setBusyId(seat.id);
    const res = await fetch(`/api/portal/company?id=${encodeURIComponent(seat.id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    setBusyId('');
    setMsg(json.error || (res.ok ? 'Seat removed. That login no longer shares this account.' : 'Could not remove the seat'));
    if (res.ok) await load();
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Company seats</h1>
      <p className="text-sm text-muted-foreground">
        Invite a person who already has a portal login. Access starts after they accept.
        Viewers read services. Billing seats read invoices. Operators can run delivered servers.
        Seats do not create a second invoice.
      </p>
      {pendingInvites.length ? (
        <div className="rounded border border-border p-3 space-y-2">
          <p className="text-sm font-medium">Invites waiting for you</p>
          {pendingInvites.map((invite) => (
            <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {invite.owner_email || 'Account owner'} · {invite.role}
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  className="text-xs underline"
                  onClick={async () => {
                    const res = await fetch('/api/portal/company', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: invite.id, decision: 'accept' }),
                    });
                    const json = await res.json().catch(() => ({}));
                    setMsg(json.error || (res.ok ? 'Seat accepted.' : 'Could not accept the invite'));
                    if (res.ok) await load();
                  }}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="text-xs text-red-500"
                  onClick={async () => {
                    const res = await fetch('/api/portal/company', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: invite.id, decision: 'decline' }),
                    });
                    const json = await res.json().catch(() => ({}));
                    setMsg(json.error || (res.ok ? 'Invite declined.' : 'Could not decline the invite'));
                    if (res.ok) await load();
                  }}
                >
                  Decline
                </button>
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <form onSubmit={addSeat} className="flex flex-wrap gap-2">
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Their portal email"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as (typeof ROLES)[number])}
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        >
          {ROLES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black" type="submit">
          Invite seat
        </button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}
      <ul className="divide-y divide-border rounded border border-border">
        {seats.map((seat) => (
          <li key={seat.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
            <div>
              <p className="text-sm">{seat.email || 'Portal user'}</p>
              <p className="font-mono text-[11px] text-muted-foreground">{seat.user_id}</p>
              <p className="text-[11px] text-muted-foreground">
                {seat.status === 'pending' ? 'Waiting for accept' : seat.status === 'declined' ? 'Declined' : 'Active'}
                {' · '}
                Added {seat.created_at ? new Date(seat.created_at).toLocaleString('en-IN') : 'recently'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={seat.role}
                disabled={busyId === seat.id}
                onChange={(e) => void changeRole(seat, e.target.value)}
                className="rounded border border-border bg-background px-2 py-1 text-xs"
              >
                {ROLES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyId === seat.id}
                onClick={() => void removeSeat(seat)}
                className="text-xs text-red-500"
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      {seats.length === 0 && <p className="text-sm text-muted-foreground">No extra seats.</p>}
    </div>
  );
}
