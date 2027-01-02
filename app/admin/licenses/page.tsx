'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminProductHeader } from '@/components/console/ProductConsole';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { AdminUserPicker } from '../components/AdminUserPicker';

type LicenseRow = {
  id: string;
  product_id: string;
  holder_type: string;
  holder_id: string;
  tier: string;
  status: string;
  expires_at: string;
  seats: number;
  sku_id: string | null;
};

const PRODUCTS = ['reseller_panel', 'analytics', 'deal_room', 'vdr', 'dns', 'storage', 'ai'];

export default function AdminLicensesPage() {
  const [rows, setRows] = useState<LicenseRow[]>([]);
  const [msg, setMsg] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const queryRef = useRef(query);
  queryRef.current = query;
  const [issue, setIssue] = useState({
    productId: 'analytics',
    holderType: 'user',
    holderId: '',
    tier: 'starter',
    termDays: '365',
  });

  const load = useCallback(async (q?: string) => {
    const res = await adminFetch('list-module-licenses', { q: q ?? queryRef.current });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setRows([]);
      setLoadError((json as { error?: string }).error || 'Could not load licenses');
      return;
    }
    setLoadError('');
    setRows((json as { licenses?: LicenseRow[] }).licenses || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function issueLicense(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await adminFetch('issue-module-license', {
      productId: issue.productId,
      holderType: issue.productId === 'reseller_panel' ? 'reseller' : issue.holderType,
      holderId: issue.holderId.trim(),
      tier: issue.tier,
      termDays: Number(issue.termDays) || 365,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(res.ok ? 'License issued.' : (json as { error?: string }).error || 'Issue failed');
    if (res.ok) {
      setIssue((prev) => ({ ...prev, holderId: '' }));
      await load();
    }
  }

  async function mutate(id: string, payload: Record<string, unknown>) {
    setBusy(true);
    const res = await adminFetch('update-module-license', { id, ...payload });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(res.ok ? 'License updated.' : (json as { error?: string }).error || 'Update failed');
    if (res.ok) await load();
  }

  const deskLicenses = useAutoDesk(rows, 'licenses', { source: rows });
  return (
    <div className="space-y-4 p-4 md:p-6">
      <AdminProductHeader
        title="Module licenses"
        description="Issue, extend, suspend, or revoke licenses. Empty means none have been issued yet."
      />
      {msg ? <p className="text-sm text-bad">{msg}</p> : null}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load(query);
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search product, holder, SKU, or status"
          className="w-full max-w-md rounded border border-hairline bg-background px-2 py-1.5 text-sm"
        />
        <button type="submit" className="rounded border border-hairline px-3 py-1.5 text-sm">Search</button>
      </form>
      <form onSubmit={issueLicense} className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
        <select
          value={issue.productId}
          onChange={(e) => setIssue((prev) => ({ ...prev, productId: e.target.value }))}
          className="rounded border border-hairline bg-background px-2 py-1.5 text-sm"
        >
          {PRODUCTS.map((product) => (
            <option key={product} value={product}>
              {product}
            </option>
          ))}
        </select>
        <div className="md:col-span-2">
          <AdminUserPicker
            value={issue.holderId}
            onChange={(userId) => setIssue((prev) => ({ ...prev, holderId: userId }))}
            placeholder="Holder email or UUID"
          />
        </div>
        <select
          value={issue.tier}
          onChange={(e) => setIssue((prev) => ({ ...prev, tier: e.target.value }))}
          className="rounded border border-hairline bg-background px-2 py-1.5 text-sm"
        >
          <option value="starter">starter</option>
          <option value="pro">pro</option>
          <option value="business">business</option>
        </select>
        <input
          value={issue.termDays}
          onChange={(e) => setIssue((prev) => ({ ...prev, termDays: e.target.value }))}
          className="rounded border border-hairline bg-background px-2 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50"
        >
          Issue license
        </button>
      </form>
      {loadError ? (
        <p className="text-sm text-bad">{loadError} <button type="button" className="underline" onClick={() => void load()}>Retry</button></p>
      ) : rows.length === 0 ? (
        <ConsoleEmpty title={query ? 'No licenses match this search' : 'No licenses issued'} hint="Issue a license above, or fulfill a license SKU to mint the first row." />
      ) : (
        <div className="overflow-x-auto rounded border border-hairline">
          <AutoToolbar desk={deskLicenses} noSearch />
          <table className="w-full text-left text-[12.5px]">
            <thead className="bg-muted/30 text-[10px] uppercase tracking-wide text-text-muted-v4">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Holder</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Expires</th>
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {deskLicenses.visible.map((row) => (
                <tr key={row.id} className="border-t border-hairline">
                  <td className="px-3 py-2 font-medium">{row.product_id}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {row.holder_type}:{row.holder_id.slice(0, 8)}
                  </td>
                  <td className="px-3 py-2">{row.tier}</td>
                  <td className="px-3 py-2">{row.status}</td>
                  <td className="px-3 py-2">{new Date(row.expires_at).toLocaleString('en-IN')}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{(row.sku_id || '—').replace(/coneshare/gi, 'vdr')}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <button type="button" disabled={busy} className="text-[11px] underline" onClick={() => { if (!window.confirm('Extend this license by 30 days?')) return; void mutate(row.id, { extendDays: 30 }); }}>
                        +30d
                      </button>
                      <button type="button" disabled={busy} className="text-[11px] underline" onClick={() => { if (!window.confirm('Suspend this license?')) return; void mutate(row.id, { status: 'suspended' }); }}>
                        Suspend
                      </button>
                      <button type="button" disabled={busy} className="text-[11px] underline" onClick={() => { if (!window.confirm('Restore this license to active?')) return; void mutate(row.id, { status: 'active' }); }}>
                        Restore
                      </button>
                      <button type="button" disabled={busy} className="text-[11px] text-red-500" onClick={() => { if (!window.confirm('Revoke this license? The holder loses the module until a new license is issued.')) return; void mutate(row.id, { status: 'revoked' }); }}>
                        Revoke
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <DeskPager desk={deskLicenses} />
        </div>
      )}
    </div>
  );
}
