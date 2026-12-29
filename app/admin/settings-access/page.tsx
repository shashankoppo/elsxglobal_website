'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';

type Policy = {
  id?: string;
  scope: string;
  scope_key: string;
  checkout_rpm: number | null;
  payment_rpm: number | null;
  api_rpm: number | null;
  seat_limit: number | null;
  usage_cap_paise: number | null;
  notes?: string | null;
};

export default function AccessRatesPage() {
  const context = useAdmin();
  const isMaster = context?.admin?.role === 'master';
  const [rows, setRows] = useState<Policy[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    scope: 'global',
    scope_key: '*',
    checkout_rpm: '8',
    payment_rpm: '20',
    api_rpm: '60',
    seat_limit: '25',
    usage_cap_paise: '',
    notes: '',
  });

  const load = useCallback(async () => {
    const res = await adminFetch('list-access-rates');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((json as { error?: string }).error || 'Access rates could not be loaded');
      return;
    }
    setError('');
    setRows(((json as { policies?: Policy[] }).policies || []) as Policy[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!isMaster) return;
    setBusy(true);
    setMsg('');
    const res = await adminFetch('save-access-rate', {
      scope: form.scope,
      scope_key: form.scope === 'global' ? '*' : form.scope_key,
      checkout_rpm: form.checkout_rpm ? Number(form.checkout_rpm) : null,
      payment_rpm: form.payment_rpm ? Number(form.payment_rpm) : null,
      api_rpm: form.api_rpm ? Number(form.api_rpm) : null,
      seat_limit: form.seat_limit ? Number(form.seat_limit) : null,
      usage_cap_paise: form.usage_cap_paise ? Number(form.usage_cap_paise) : null,
      notes: form.notes,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Save failed');
      return;
    }
    setMsg('Access rate saved and will enforce on the next request.');
    await load();
  }

  async function remove(id?: string) {
    if (!id || !isMaster) return;
    if (!window.confirm('Delete this access-rate policy?')) return;
    const res = await adminFetch('delete-access-rate', { id });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Delete failed');
      return;
    }
    await load();
  }

  const deskAccessRates = useAutoDesk(rows, 'access-rates', { source: rows });
  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Access rates"
        description="Master-only caps for checkout, payments, customer API keys, seats, and usage. User rows override role, plan, then global. Defaults stay 8 / 20 / 60 / 25 until a policy is saved."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Access rates' }]}
      />
      {!isMaster ? (
        <p className="text-sm text-amber-300">Only the master super-user can change access rates.</p>
      ) : null}
      {error ? (
        <p className="text-sm text-red-400">
          {error}{' '}
          <button type="button" className="underline" onClick={() => void load()}>Retry</button>
        </p>
      ) : null}
      {msg ? <p className="text-sm">{msg}</p> : null}
      {isMaster ? (
        <form onSubmit={(e) => void save(e)} className="rounded-lg border border-border p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs space-y-1">
            <span>Scope</span>
            <select className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value, scope_key: e.target.value === 'global' ? '*' : form.scope_key })}>
              <option value="global">global</option>
              <option value="role">role</option>
              <option value="user">user</option>
              <option value="plan">plan</option>
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>Scope key</span>
            <input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.scope_key} disabled={form.scope === 'global'} onChange={(e) => setForm({ ...form, scope_key: e.target.value })} placeholder="user UUID, role, or plan id" />
          </label>
          <label className="text-xs space-y-1"><span>Checkout RPM</span><input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.checkout_rpm} onChange={(e) => setForm({ ...form, checkout_rpm: e.target.value })} /></label>
          <label className="text-xs space-y-1"><span>Payment RPM</span><input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.payment_rpm} onChange={(e) => setForm({ ...form, payment_rpm: e.target.value })} /></label>
          <label className="text-xs space-y-1"><span>API RPM</span><input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.api_rpm} onChange={(e) => setForm({ ...form, api_rpm: e.target.value })} /></label>
          <label className="text-xs space-y-1"><span>Seat limit</span><input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.seat_limit} onChange={(e) => setForm({ ...form, seat_limit: e.target.value })} /></label>
          <label className="text-xs space-y-1"><span>Usage cap (paise)</span><input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.usage_cap_paise} onChange={(e) => setForm({ ...form, usage_cap_paise: e.target.value })} /></label>
          <label className="text-xs space-y-1 sm:col-span-2"><span>Notes</span><input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          <button type="submit" disabled={busy} className="rounded-md bg-primary text-primary-foreground px-3 py-2 text-sm disabled:opacity-50">Save policy</button>
        </form>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <AutoToolbar desk={deskAccessRates} />
        <table className="w-full text-sm">
          <thead className="bg-muted/30 text-left">
            <tr>
              <th className="p-2">Scope</th>
              <th className="p-2">Key</th>
              <th className="p-2">Checkout</th>
              <th className="p-2">Payment</th>
              <th className="p-2">API</th>
              <th className="p-2">Seats</th>
              <th className="p-2">Usage cap</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {deskAccessRates.visible.map((row) => (
              <tr key={row.id || `${row.scope}:${row.scope_key}`} className="border-t border-border">
                <td className="p-2">{row.scope}</td>
                <td className="p-2 font-mono text-xs">{row.scope_key}</td>
                <td className="p-2">{row.checkout_rpm ?? '—'}</td>
                <td className="p-2">{row.payment_rpm ?? '—'}</td>
                <td className="p-2">{row.api_rpm ?? '—'}</td>
                <td className="p-2">{row.seat_limit ?? '—'}</td>
                <td className="p-2">{row.usage_cap_paise ?? '—'}</td>
                <td className="p-2">
                  {isMaster ? <button type="button" className="text-xs underline text-red-400" onClick={() => void remove(row.id)}>Delete</button> : null}
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr><td className="p-3 text-muted-foreground" colSpan={8}>No saved policies. Built-in defaults are enforcing.</td></tr>
            ) : null}
          </tbody>
        </table>
        <DeskPager desk={deskAccessRates} />
      </div>
    </div>
  );
}
