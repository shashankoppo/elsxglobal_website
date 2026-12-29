'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminUserPicker } from '../components/AdminUserPicker';

type Ledger = {
  id: string;
  user_id?: string | null;
  plan_id?: string | null;
  period_start?: string;
  period_end?: string;
  hours_included?: number;
  hours_used?: number;
  status?: string;
};

export default function AdminRetainersPage() {
  const [userId, setUserId] = useState('');
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [burn, setBurn] = useState({ ledgerId: '', hours: '1', note: '', planId: 'retainer-support-starter' });

  async function load(scopeUserId = userId.trim()) {
    setBusy(true);
    const res = await adminFetch('list-retainer-ledgers', scopeUserId ? { userId: scopeUserId } : {});
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setLedgers([]);
      setMsg((json as { error?: string }).error || 'Load failed');
      return;
    }
    const rows = (json as { ledgers?: Ledger[] }).ledgers || [];
    setLedgers(rows);
    setMsg(
      scopeUserId
        ? `Loaded ${rows.length} ledger(s) for this customer`
        : `Loaded ${rows.length} open ledger(s) across customers`
    );
  }

  useEffect(() => {
    void load('');
    // Fleet queue on first paint so staff do not need a UUID first.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const deskRetainers = useAutoDesk(ledgers, 'retainers', { source: ledgers });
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
        <AdminUserPicker
          value={userId}
          onChange={(id) => setUserId(id)}
          placeholder="Find customer by email or UUID"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void load()}
            className="rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Load customer ledgers
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void load('')}
            className="rounded-md border border-border px-4 py-2 text-sm disabled:opacity-50"
          >
            Show fleet queue
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <AutoToolbar desk={deskRetainers} />
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Ledger</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Plan</th>
              <th className="p-3">Period</th>
              <th className="p-3">Used / Included</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {deskRetainers.visible.map((l) => (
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
                <td className="p-3 font-mono text-xs">
                  {l.user_id ? (
                    <a className="underline" href={`/admin/users/?user=${encodeURIComponent(l.user_id)}`}>{l.user_id.slice(0, 8)}…</a>
                  ) : userId ? userId.slice(0, 8) : '—'}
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
        <DeskPager desk={deskRetainers} />
      </div>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Burn hours</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span>Ledger</span>
            <select
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={burn.ledgerId}
              onChange={(e) => setBurn((b) => ({ ...b, ledgerId: e.target.value }))}
            >
              <option value="">Open a new ledger from the plan</option>
              {ledgers.map((ledger) => (
                <option key={ledger.id} value={ledger.id}>
                  {ledger.plan_id || ledger.id.slice(0, 8)} · {Number(ledger.hours_used || 0)}/{Number(ledger.hours_included || 0)}h
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>Plan (if opening ledger)</span>
            <select
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={burn.planId}
              onChange={(e) => setBurn((b) => ({ ...b, planId: e.target.value }))}
            >
              <option value="retainer-support-starter">retainer-support-starter</option>
              <option value="retainer-support-pro">retainer-support-pro</option>
              <option value="retainer-devops">retainer-devops</option>
            </select>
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
