'use client';

import { useCallback, useEffect, useState } from 'react';
import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';
import { ConsoleBtn } from '@/components/console/ConsoleKit';
import { HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { apiErrorMessage } from '@/lib/portal/desk-contract';

type PoolRow = { id: string; name: string; metadata: Record<string, unknown> };

function InProcessPicker() {
  const [rows, setRows] = useState<PoolRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/portal/network-desk?kind=load-balancing', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    const list = Array.isArray(json?.data?.resources) ? json.data.resources : [];
    setRows(
      list
        .filter((item: unknown) => item && typeof item === 'object')
        .map((item: { id?: string; name?: string; metadata?: Record<string, unknown> }) => ({
          id: String(item.id || ''),
          name: String(item.name || ''),
          metadata: item.metadata && typeof item.metadata === 'object' ? item.metadata : {},
        }))
        .filter((row: PoolRow) => row.id),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = rows.find((row) => row.id === selectedId) || rows[0] || null;
  const lastPick = selected ? String(selected.metadata.lastPickOrigin || '') : '';

  async function pick() {
    if (!selected) return;
    setBusy(true);
    setError('');
    setNotice('');
    const res = await fetch('/api/portal/network-desk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'load-balancing', action: 'pick', id: selected.id }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The in-process picker did not name an origin.'));
      return;
    }
    const origin = String(json?.data?.pick?.origin || '');
    setNotice(origin ? `In-process picker named ${origin} on this deployment only.` : 'In-process picker finished.');
    await load();
  }

  return (
    <div className="space-y-3 rounded border border-hairline p-4">
      <p className="text-sm font-medium">In-process origin picker</p>
      <p className="text-xs text-text-muted-v4">
        This picker names the next pool origin on this deployment only. It does not terminate TLS, run an ELB fleet, or shift public traffic.
      </p>
      {rows.length === 0 ? <p className="text-xs text-text-muted-v4">Save a pool before picking an origin.</p> : null}
      {rows.length > 0 ? (
        <label className="block space-y-1 text-xs text-text-muted-v4">
          Pool
          <select className="h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={selected?.id || ''} onChange={(event) => setSelectedId(event.target.value)}>
            {rows.map((row) => (
              <option key={row.id} value={row.id}>{row.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      <HonestMeter label="Last in-process pick" value={lastPick || null} />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      <ConsoleBtn variant="primary" disabled={busy || !selected} onClick={() => void pick()}>Pick next origin</ConsoleBtn>
    </div>
  );
}

export function LoadBalancingConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <div className="space-y-4">
      <CatalogRecordDesk
        leaf={leaf}
        spec={{
          kind: 'load-balancing',
          title: 'Load balancing',
          href: '/portal/desk/load-balancing',
          honesty: 'Origin pools and health paths are saved on this account. Health is shown only after HTTP probes of the saved pool origins. An in-process picker on this deployment can name the next origin. This is not an ELB fleet and not Global Accelerator.',
          provider: 'Load balancing store',
          createLabel: 'Save origin pool',
          emptyTitle: 'No origin pools',
          emptyHint: 'Save a hostname, pool, and health path, then probe each origin.',
          leaves: [
            { id: 'overview', label: 'Overview' },
            { id: 'routes', label: 'Routes' },
            { id: 'health', label: 'Health' },
            { id: 'settings', label: 'Settings' },
          ],
          fields: [
            { key: 'hostname', label: 'Hostname', placeholder: 'app.example.com' },
            { key: 'pool', label: 'Pool', placeholder: 'origin-a.example.com,origin-b.example.com' },
            { key: 'healthPath', label: 'Health path', placeholder: '/health' },
          ],
          meters: [
            { label: 'Pools', from: 'count' },
            { label: 'Healthy', from: 'healthy' },
          ],
          probe: true,
          probeLabel: 'Probe pool',
        }}
      />
      {leaf === 'overview' || leaf === 'routes' || leaf === 'settings' ? <InProcessPicker /> : null}
    </div>
  );
}

export default LoadBalancingConsole;
