'use client';

import { useState } from 'react';
import { adminFetch } from './admin-fetch';

/** Shared operator buttons for CSV export, service sync, renewal payment links. */
export function OpsToolsBar() {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');

  async function exportCsv() {
    setBusy('csv');
    setMsg('');
    const res = await adminFetch('export-orders-csv', {});
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Export failed');
      return;
    }
    const csv = String((json as { csv?: string }).csv || '');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Orders CSV downloaded');
  }

  async function syncServices() {
    setBusy('sync');
    setMsg('');
    const res = await adminFetch('sync-services', {});
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Sync failed');
      return;
    }
    setMsg(`Synced ${(json as { synced?: number }).synced ?? 0} missing service row(s)`);
  }

  async function renewalLinks() {
    setBusy('renew');
    setMsg('');
    const res = await adminFetch('create-renewal-payment-links', { maxDays: 3, limit: 40 });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Renewal links failed');
      return;
    }
    const links = ((json as { links?: Array<{ shortUrl?: string; serviceId?: string }> }).links || [])
      .map((l) => l.shortUrl)
      .filter(Boolean);
    const count = (json as { created?: number }).created ?? links.length;
    setMsg(
      links.length
        ? `Created ${count} link(s): ${links.slice(0, 3).join(' · ')}${links.length > 3 ? '…' : ''}`
        : `Created ${count} renewal payment link(s)`
    );
  }

  return (
    <div className="rounded-xl border border-border p-3 space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Ops tools</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void exportCsv()}
          className="rounded border px-2.5 py-1 text-xs disabled:opacity-50"
        >
          {busy === 'csv' ? '…' : 'Export orders CSV'}
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void syncServices()}
          className="rounded border px-2.5 py-1 text-xs disabled:opacity-50"
        >
          {busy === 'sync' ? '…' : 'Sync missing services'}
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void renewalLinks()}
          className="rounded border px-2.5 py-1 text-xs disabled:opacity-50"
        >
          {busy === 'renew' ? '…' : 'Create renewal payment links'}
        </button>
      </div>
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}
