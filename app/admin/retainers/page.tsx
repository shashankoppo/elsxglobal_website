'use client';

import { useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

type Ledger = {
  id: string;
  plan_id?: string | null;
  period_start?: string;
  period_end?: string;
  hours_included?: number;
  hours_used?: number;
  status?: string;
};

export default function AdminRetainersPage() {
  const [userId, setUserId] = useState('');
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Array<{ user_id: string; email?: string }>>([]);
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [burn, setBurn] = useState({ ledgerId: '', hours: '1', note: '', planId: 'retainer-support-starter' });

  async function searchCustomers() {
    const q = query.trim().toLowerCase();
    if (!q) {
      setMsg('Enter an email or user UUID');
      return;
    }
    setBusy(true);
    const res = await adminFetch('list-users');
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    const users = ((json as { users?: Array<{ user_id: string; email?: string }> }).users || []).filter((row) => {
      const email = String(row.email || '').toLowerCase();
      return email.includes(q) || String(row.user_id || '').toLowerCase().includes(q);
    });
    setMatches(users.slice(0, 12));
    if (users.length === 1) {
      setUserId(users[0].user_id);
    }
    setMsg(users.length ? `Found ${users.length} customer(s)` : 'No matching customer');
  }

  async function load() {
    if (!userId.trim()) {
      setMsg('Choose a customer or enter a user UUID');
      return;
    }
    setBusy(true);
    const res = await adminFetch('list-retainer-ledgers', { userId: userId.trim() });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Load failed');
      return;
    }
    setLedgers((json as { ledgers?: Ledger[] }).ledgers || []);
    setMsg(`Loaded ${(json as { ledgers?: Ledger[] }).ledgers?.length || 0} ledger(s)`);
  }

  async function burnHours() {
    setBusy(true);
    const res = await adminFetch('burn-retainer-hours', {
      ledgerId: burn.ledgerId || undefined,
      userId: userId.trim() || undefined,
      planId: burn.planId,
      hours: Number(burn.hours),
      note: burn.note || undefined,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Burn failed');
      return;
    }
    setMsg(
      `Burned ${burn.hours}h — remaining ${
        (json as { remaining?: number }).remaining ?? '?'
      }`
    );
    await load();
  }

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold">Retainer hours</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Burn engineering hours against monthly retainer ledgers (opened on paid retainer fulfill).
        </p>
      </div>

      {msg ? <p className="text-sm text-signal">{msg}</p> : null}

      <div className="rounded-xl border border-border p-4 space-y-3">
        <label className="text-xs space-y-1 block">
          <span>Find customer by email or UUID</span>
          <div className="flex flex-wrap gap-2">
            <input
              className="min-w-[16rem] flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="customer@example.com"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void searchCustomers()}
              className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
            >
              Search
            </button>
          </div>
        </label>
        {matches.length > 0 ? (
          <ul className="space-y-1 text-xs">
            {matches.map((row) => (
              <li key={row.user_id}>
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    setUserId(row.user_id);
                    setQuery(row.email || row.user_id);
                  }}
                >
                  {row.email || 'no email'} · {row.user_id}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <label className="text-xs space-y-1 block">
          <span>Customer user ID</span>
          <input
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-mono"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder="uuid"
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          className="rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          Load ledgers
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Ledger</th>
              <th className="p-3">Plan</th>
              <th className="p-3">Period</th>
              <th className="p-3">Used / Included</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {ledgers.map((l) => (
              <tr key={l.id} className="border-t border-border">
                <td className="p-3 font-mono text-xs">
                  <button
                    type="button"
                    className="underline text-signal"
                    onClick={() => setBurn((b) => ({ ...b, ledgerId: l.id }))}
                  >
                    {l.id.slice(0, 8)}…
                  </button>
                </td>
                <td className="p-3">{l.plan_id}</td>
                <td className="p-3 text-xs">
                  {l.period_start} → {l.period_end}
                </td>
                <td className="p-3">
                  {Number(l.hours_used || 0)} / {Number(l.hours_included || 0)}
                </td>
                <td className="p-3">{l.status}</td>
              </tr>
            ))}
            {!ledgers.length ? (
              <tr>
                <td className="p-4 text-muted-foreground" colSpan={5}>
                  No ledgers for this user.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Burn hours</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span>Ledger ID (or leave empty + planId)</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-mono"
              value={burn.ledgerId}
              onChange={(e) => setBurn((b) => ({ ...b, ledgerId: e.target.value }))}
            />
          </label>
          <label className="text-xs space-y-1">
            <span>Plan ID (if opening ledger)</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={burn.planId}
              onChange={(e) => setBurn((b) => ({ ...b, planId: e.target.value }))}
            />
          </label>
          <label className="text-xs space-y-1">
            <span>Hours</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={burn.hours}
              onChange={(e) => setBurn((b) => ({ ...b, hours: e.target.value }))}
            />
          </label>
          <label className="text-xs space-y-1">
            <span>Note</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={burn.note}
              onChange={(e) => setBurn((b) => ({ ...b, note: e.target.value }))}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void burnHours()}
          className="rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          Burn hours
        </button>
      </div>
    </div>
  );
}
