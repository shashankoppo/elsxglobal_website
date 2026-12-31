'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { CONTACT } from '@/lib/contact';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { useDeskSync } from '@/hooks/use-desk-sync';

type HostnameRow = {
  id: string;
  name: string;
  hostname: string;
  origin: string;
  environment: string | null;
  status: string;
  dnsStatus: string;
  dnsDetail: string;
  cnameRecords: string[];
  addresses: string[];
  certificate: string;
  certDetail: string;
  certSubject: string;
  certIssuer: string;
  certNotAfter: string | null;
  lastCheckedAt: string | null;
};

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

function apiError(json: unknown, fallback: string): string {
  if (!json || typeof json !== 'object') return fallback;
  const error = (json as { error?: unknown }).error;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return fallback;
}

function asRows(value: unknown): HostnameRow[] {
  return Array.isArray(value) ? (value as HostnameRow[]) : [];
}

export function CustomHostnamesConsole({ leaf = 'overview' }: { leaf?: string }) {
  const [rows, setRows] = useState<HostnameRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [hostname, setHostname] = useState('');
  const [origin, setOrigin] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [selectedId, setSelectedId] = useState('');
  const [cnameTarget, setCnameTarget] = useState('www.elsxglobal.com');
  const [platformAddresses, setPlatformAddresses] = useState<string[]>([]);
  const [editOrigin, setEditOrigin] = useState('');
  const [editEnvironment, setEditEnvironment] = useState('production');
  const service = catalogServiceById('custom-hostnames');
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const knownLeaf = activeLeaf === 'overview' || leaves.some((item) => item.id === activeLeaf);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/portal/custom-hostnames', { cache: 'no-store', credentials: 'include' });
    const json = await res.json().catch(() => ({}));
    const data = json.data || json;
    if (!res.ok) {
      setError(apiError(json, 'Custom hostnames could not be loaded.'));
    } else {
      setError('');
      setRows(asRows(data.resources));
      setEvents(Array.isArray(data.events) ? data.events : []);
      if (typeof data.cnameTarget === 'string' && data.cnameTarget) setCnameTarget(data.cnameTarget);
      setPlatformAddresses(Array.isArray(data.platformAddresses) ? data.platformAddresses.map(String) : []);
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/desk/custom-hostnames', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const selected = rows.find((row) => row.id === selectedId) || rows[0] || null;

  useEffect(() => {
    if (!selected) return;
    setEditOrigin(selected.origin || '');
    setEditEnvironment(selected.environment || 'production');
  }, [selected]);
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => `${row.hostname} ${row.status} ${row.origin} ${row.certificate} ${row.dnsStatus}`.toLowerCase().includes(needle));
  }, [rows, search]);

  async function create() {
    const host = hostname.trim().toLowerCase();
    if (!host.includes('.')) {
      setError('Enter a hostname such as app.example.com.');
      return;
    }
    setBusy(true);
    const res = await fetch('/api/portal/custom-hostnames', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', hostname: host, origin: origin.trim(), environment }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(apiError(json, 'The hostname was not saved.'));
      return;
    }
    const probe = (json.data || json).probe;
    setNotice(
      probe?.certStatus === 'present'
        ? 'Hostname saved. DNS points here and a TLS handshake presented a matching certificate.'
        : 'Hostname saved. Certificate stays pending or failed until DNS and a TLS handshake succeed.',
    );
    setHostname('');
    setOrigin('');
    await load();
  }

  async function check(row: HostnameRow) {
    setBusy(true);
    const res = await fetch('/api/portal/custom-hostnames', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'check', id: row.id }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(apiError(json, 'The DNS and TLS check did not complete.'));
      return;
    }
    const probe = (json.data || json).probe;
    setNotice(
      probe?.certStatus === 'present'
        ? `TLS handshake succeeded for ${row.hostname}.`
        : `Check finished. Certificate is ${probe?.certStatus || 'pending'}.`,
    );
    await load();
  }

  async function saveSettings(row: HostnameRow, nextOrigin: string, nextEnvironment: string) {
    setBusy(true);
    const res = await fetch('/api/portal/custom-hostnames', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'settings', id: row.id, origin: nextOrigin, environment: nextEnvironment }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(apiError(json, 'The hostname record was not updated.'));
      return;
    }
    setNotice('Hostname settings saved.');
    await load();
  }

  async function setStatus(row: HostnameRow, action: 'enable' | 'disable') {
    setBusy(true);
    const res = await fetch('/api/portal/custom-hostnames', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, id: row.id }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setError(apiError(json, 'Status was not saved.'));
    else setNotice(action === 'disable' ? 'Hostname disabled.' : 'Hostname enabled and rechecked.');
    await load();
  }

  async function remove(row: HostnameRow) {
    if (!window.confirm(`Delete hostname ${row.hostname}?`)) return;
    setBusy(true);
    const res = await fetch(`/api/portal/custom-hostnames?id=${encodeURIComponent(row.id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    setBusy(false);
    if (!res.ok) setError('The hostname record was not deleted.');
    else setNotice('Hostname record deleted.');
    await load();
  }

  if (!knownLeaf) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Custom hostnames. Use the desk tabs to open a listed leaf." />;
  }

  const initialLoading = loading && rows.length === 0 && !error;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Custom hostnames"
        description="Store a customer hostname, check live DNS CNAME or A records, and record certificate status from a TLS handshake to port 443."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/desk/custom-hostnames', label: 'Custom hostnames' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={(leaves.length ? leaves : [{ id: 'overview', href: '/portal/desk/custom-hostnames', label: 'Overview' }]).map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected
        provider="DNS and TLS observation"
        detail={`Point CNAME to ${cnameTarget}${platformAddresses.length ? ` or A/AAAA to ${platformAddresses.slice(0, 4).join(', ')}` : ''}. A certificate is recorded as present only after a trusted handshake. The reverse proxy must already terminate TLS for that name. This desk is not a public certificate authority.`}
      />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Hostnames" value={rows.length} />
        <HonestMeter label="DNS pointing here" value={rows.filter((row) => row.dnsStatus === 'cname_ok' || row.dnsStatus === 'a_ok').length} />
        <HonestMeter label="TLS present" value={rows.filter((row) => row.certificate === 'present').length} />
        <HonestMeter label="Pending or failed" value={rows.filter((row) => row.certificate !== 'present').length} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'}. Help:{' '}
        <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
      </p>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {initialLoading ? <LeafLoadingPanel label="Custom hostnames" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing hostnames…</p> : null}

      {(activeLeaf === 'overview' || activeLeaf === 'hostnames' || activeLeaf === 'records') ? (
        <form
          className="grid gap-2 rounded-2xl border border-hairline p-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <label className="text-sm">Hostname
            <input className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm" value={hostname} onChange={(e) => setHostname(e.target.value)} placeholder="app.example.com" required />
          </label>
          <label className="text-sm">Origin
            <input className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm" value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="origin.example.com" />
          </label>
          <label className="text-sm">Environment
            <input className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value)} />
          </label>
          <p className="text-xs text-text-muted-v4 self-end">
            After save, this desk looks up CNAME/A and attempts a TLS handshake. It does not mint a certificate.
          </p>
          <div className="md:col-span-2">
            <ConsoleBtn variant="primary" type="submit" disabled={busy}>Save hostname</ConsoleBtn>
          </div>
        </form>
      ) : null}

      {activeLeaf === 'certificates' ? (
        visible.length === 0 ? (
          <ConsoleEmpty title="No certificates recorded" hint="Save a hostname, then check DNS and TLS. This desk does not mint a certificate." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-hairline">
            <table className="w-full text-sm">
              <thead className="bg-ink-surface text-xs text-text-muted-v4">
                <tr>
                  <th className="px-3 py-2 text-left">Hostname</th>
                  <th className="px-3 py-2 text-left">Certificate</th>
                  <th className="px-3 py-2 text-left">Issuer</th>
                  <th className="px-3 py-2 text-left">Expires</th>
                  <th className="px-3 py-2 text-left">Last check</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="px-3 py-2 font-medium">{row.hostname}</td>
                    <td className="px-3 py-2">{row.certificate || 'pending'}</td>
                    <td className="px-3 py-2">{row.certIssuer || '—'}</td>
                    <td className="px-3 py-2">{row.certNotAfter || '—'}</td>
                    <td className="px-3 py-2">{row.lastCheckedAt || '—'}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" className="text-signal" disabled={busy} onClick={() => void check(row)}>Check DNS and TLS</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {activeLeaf === 'events' ? (
        events.length === 0 ? (
          <ConsoleEmpty title="No hostname events" hint="Empty stays empty until a hostname is saved or checked." />
        ) : (
          <ul className="divide-y divide-hairline rounded-2xl border border-hairline">
            {events.map((event, index) => (
              <li key={event.id || String(index)} className="px-4 py-3 text-sm">
                {event.action || 'event'} · {event.outcome || ''} · {event.detail || ''}
                <span className="block text-xs text-text-muted-v4">{event.created_at || ''}</span>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {activeLeaf !== 'events' && activeLeaf !== 'certificates' && !initialLoading ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter hostnames" />
          {!loading && visible.length === 0 ? (
            <ConsoleEmpty title="No custom hostnames" hint={`Save a hostname, then CNAME it to ${cnameTarget}.`} />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-hairline">
              <table className="w-full text-sm">
                <thead className="bg-ink-surface text-xs text-text-muted-v4">
                  <tr>
                    <th className="px-3 py-2 text-left">Hostname</th>
                    <th className="px-3 py-2 text-left">DNS</th>
                    <th className="px-3 py-2 text-left">Certificate</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Origin</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={row.id} className="border-t border-hairline">
                      <td className="px-3 py-2">
                        <button type="button" className="font-medium hover:text-signal" onClick={() => setSelectedId(row.id)}>
                          {row.hostname}
                        </button>
                      </td>
                      <td className="px-3 py-2">{row.dnsStatus || 'pending'}</td>
                      <td className="px-3 py-2">{row.certificate || 'pending'}</td>
                      <td className="px-3 py-2">{row.status}</td>
                      <td className="px-3 py-2">{row.origin || '—'}</td>
                      <td className="px-3 py-2 text-right space-x-2">
                        <button type="button" className="text-signal" disabled={busy} onClick={() => void check(row)}>Check</button>
                        <button type="button" className="text-signal" disabled={busy} onClick={() => void setStatus(row, row.status === 'disabled' ? 'enable' : 'disable')}>
                          {row.status === 'disabled' ? 'Enable' : 'Disable'}
                        </button>
                        <button type="button" className="text-red-500" disabled={busy} onClick={() => void remove(row)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      {activeLeaf === 'settings' && selected ? (
        <div className="grid gap-3 rounded-2xl border border-hairline p-4 md:grid-cols-2">
          <p className="md:col-span-2 text-sm font-medium">{selected.hostname}</p>
          <label className="text-sm">Origin
            <input
              className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm"
              value={editOrigin}
              onChange={(e) => setEditOrigin(e.target.value)}
            />
          </label>
          <label className="text-sm">Environment
            <input
              className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm"
              value={editEnvironment}
              onChange={(e) => setEditEnvironment(e.target.value)}
            />
          </label>
          <p className="md:col-span-2 text-xs text-text-muted-v4">
            DNS {selected.dnsStatus}: {selected.dnsDetail || 'Not checked yet.'} Certificate {selected.certificate}: {selected.certDetail || 'Not checked yet.'}
            {selected.certIssuer ? ` Issuer ${selected.certIssuer}.` : ''}
            {selected.certNotAfter ? ` Expires ${selected.certNotAfter}.` : ''}
            {selected.lastCheckedAt ? ` Last check ${selected.lastCheckedAt}.` : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSettings(selected, editOrigin, editEnvironment)}>
              Save settings
            </ConsoleBtn>
            <ConsoleBtn disabled={busy} onClick={() => void check(selected)}>Check DNS and TLS</ConsoleBtn>
          </div>
        </div>
      ) : null}
      {activeLeaf === 'settings' && !selected && !loading ? (
        <ConsoleEmpty title="No hostname selected" hint="Save a hostname, then edit origin and environment on this leaf." />
      ) : null}
    </div>
  );
}

export default CustomHostnamesConsole;
