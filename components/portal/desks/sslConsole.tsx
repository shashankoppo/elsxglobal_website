'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';
import { daysUntilExpiry } from '@/lib/catalog/sslView';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'ssl';
const PATH = '/portal/desk/ssl';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

type PanelService = { id: string; domain: string; hostname: string; status: string };
type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

function serviceHost(row: PanelService) {
  return sanitizeHostname(row.domain) || sanitizeHostname(row.hostname);
}

function certStatusOf(row: DeskRow) {
  return meta(row, 'certStatus') || 'pending';
}

function handshakeIssuer(row: DeskRow) {
  return meta(row, 'certIssuer') || '';
}

function handshakeExpiry(row: DeskRow) {
  return meta(row, 'certNotAfter') || '';
}

function formatWhen(value: string) {
  if (!value) return 'Not checked';
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toLocaleString() : value;
}

export function SslConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [panelServices, setPanelServices] = useState<PanelService[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createNote, setCreateNote] = useState('');
  const [hostname, setHostname] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    if (hasData) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const catalogRes = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store', credentials: 'include' });
      const json = await catalogRes.json().catch(() => null);
      if (!catalogRes.ok) {
        setError(apiErrorMessage(json, 'Certificate records could not be loaded.'));
        return;
      }
      const next = extractDeskRows(json);
      setRows(next);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
      setHasData(true);
    } catch {
      setError('Certificate records could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    try {
      const purchaseRes = await fetch('/api/portal/purchases', { cache: 'no-store', credentials: 'include' });
      const purchases = await purchaseRes.json().catch(() => null);
      const listed = Array.isArray(purchases?.services)
        ? (purchases.services as Array<Record<string, unknown>>)
        : Array.isArray(purchases?.data?.services)
          ? (purchases.data.services as Array<Record<string, unknown>>)
          : [];
      setPanelServices(
        listed
          .map((row) => ({
            id: String(row.id || ''),
            domain: String(row.domain || ''),
            hostname: String(row.hostname || ''),
            status: String(row.status || ''),
          }))
          .filter((row) => row.id),
      );
    } catch {
      setPanelServices([]);
    }
  }, [hasData]);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      `${row.name} ${row.status} ${meta(row, 'hostname')} ${handshakeIssuer(row)} ${certStatusOf(row)}`.toLowerCase().includes(q),
    );
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  const matchingService = useMemo(() => {
    const host = sanitizeHostname(hostname || meta(selected, 'hostname'));
    if (!host) return null;
    return panelServices.find((row) => serviceHost(row) === host) || null;
  }, [hostname, panelServices, selected]);

  useEffect(() => {
    if (!selected) {
      setHostname('');
      setNote('');
      return;
    }
    setHostname(meta(selected, 'hostname'));
    setNote(meta(selected, 'note'));
  }, [selected]);

  const loadEvents = useCallback(async (id: string) => {
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, id, action: 'list' }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setEvents([]);
      return;
    }
    const payload = json?.data && typeof json.data === 'object' ? json.data : json;
    setEvents(Array.isArray(payload?.events) ? (payload.events as EventRow[]) : []);
  }, []);

  useEffect(() => {
    if (activeLeaf !== 'settings' || !selected) {
      setEvents([]);
      return;
    }
    void loadEvents(selected.id);
  }, [activeLeaf, loadEvents, selected]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, ...body }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The certificate request was not saved.'));
      return null;
    }
    await load();
    const payload = json?.data && typeof json.data === 'object' ? json.data : json;
    return (payload?.resource || null) as DeskRow | null;
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const host = createHostname.trim() ? sanitizeHostname(createHostname) : null;
    if (!host) {
      setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    const created = await post({ name: safeName, metadata: { hostname: host, note: createNote.trim() } });
    if (!created) return;
    if (created.id) setSelectedId(created.id);
    setName('');
    setCreateHostname('');
    setCreateNote('');
    setNotice(`Certificate record saved for ${host}. Status stays pending until Probe certificate records a handshake.`);
  }

  async function attachHost() {
    if (!selected) return;
    const host = sanitizeHostname(hostname);
    if (!host) {
      setError('A valid hostname is required.');
      return;
    }
    const updated = await post({ id: selected.id, action: 'attach_hostname', payload: { hostname: host } });
    if (!updated) return;
    setNotice(`Hostname ${host} attached. Certificate stays pending until a TLS handshake succeeds.`);
  }

  async function saveSettings() {
    if (!selected) return;
    const host = hostname.trim() ? sanitizeHostname(hostname) : null;
    if (hostname.trim() && !host) {
      setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    if (host && host !== meta(selected, 'hostname')) {
      const attached = await post({ id: selected.id, action: 'settings', payload: { key: 'hostname', value: host } });
      if (!attached) return;
    }
    const saved = await post({ id: selected.id, action: 'settings', payload: { key: 'note', value: note } });
    if (!saved) return;
    setNotice('Certificate settings saved. Issuer and expiry still come from the last handshake.');
  }

  async function requestPanelCertificate() {
    if (!matchingService) {
      setError('No hosting service on this account matches this hostname. Catalog issuance is not available.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch('/api/portal/server-action', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId: matchingService.id, action: 'request_certificate' }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The panel did not issue a certificate.'));
      return;
    }
    const message = typeof json?.message === 'string' ? json.message : 'Panel certificate request completed.';
    setNotice(`${message} Catalog still has no ACME adapter. Probe the hostname after the panel finishes.`);
  }

  async function probeCert() {
    if (!selected) return;
    if (!meta(selected, 'hostname')) {
      setError('Attach a hostname before probing the certificate.');
      return;
    }
    const updated = await post({ id: selected.id, action: 'health_check', payload: {} });
    if (!updated) return;
    const host = meta(updated, 'hostname') || meta(selected, 'hostname');
    if (meta(updated, 'handshakeOk') === 'true') {
      setNotice(
        `Handshake succeeded for ${host}. Issuer ${handshakeIssuer(updated) || 'not recorded'}. Expires ${handshakeExpiry(updated) || 'not recorded'}.`,
      );
      return;
    }
    setNotice(
      `${meta(updated, 'certDetail') || 'The TLS handshake did not present a trusted certificate.'} Status stays pending or failed until a handshake succeeds.`,
    );
  }

  async function toggle() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    const updated = await post({ id: selected.id, action });
    if (!updated) return;
    setNotice(
      action === 'disable'
        ? 'Certificate record disabled on this desk. TLS termination on the reverse proxy is unchanged.'
        : 'Certificate record enabled on this desk. Probe again if you need a fresh handshake.',
    );
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete certificate record ${selected.name}?`)) return;
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE', credentials: 'include' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The certificate record was not deleted.'));
      return;
    }
    setNotice('Certificate record deleted. Empty stays empty.');
    await load();
  }

  const presentCount = rows.filter((row) => certStatusOf(row) === 'present').length;
  const failedCount = rows.filter((row) => ['failed', 'mismatch', 'expired'].includes(certStatusOf(row))).length;
  const pendingCount = rows.filter((row) => certStatusOf(row) === 'pending').length;
  const expiringCount = rows.filter((row) => {
    const days = daysUntilExpiry(handshakeExpiry(row));
    return days != null && days >= 0 && days <= 30 && certStatusOf(row) === 'present';
  }).length;
  const selectedDays = selected ? daysUntilExpiry(handshakeExpiry(selected)) : null;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="SSL/TLS"
        description="Certificate records for hostnames on this account. Probe reads the live TLS handshake and records the presented issuer and expiry."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/security', label: 'security' },
          { label: 'SSL/TLS' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider="tls-handshake"
        detail="Probe runs DNS lookup and a TLS handshake on port 443. Issuer and expiry are copied from the presented certificate. Enable and disable change this catalog record only. No ACME adapter issues certificates from this desk."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <HonestMeter label="Certificates" value={loading ? null : rows.length} />
        <HonestMeter label="Handshake present" value={loading ? null : presentCount} />
        <HonestMeter label="Pending handshake" value={loading ? null : pendingCount} />
        <HonestMeter label="Failed handshake" value={loading ? null : failedCount} />
        <HonestMeter label="Expiring in 30 days" value={loading ? null : expiringCount} />
      </div>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/catalog?kind=ssl</p>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && !hasData ? <LeafLoadingPanel label="SSL/TLS" /> : null}
      {loading && !hasData ? <p className="text-sm text-text-muted-v4">Loading certificates…</p> : null}
      {refreshing ? <p className="text-xs text-text-muted-v4">Refreshing certificates…</p> : null}
      {!['overview', 'certificates', 'hosts', 'settings'].includes(activeLeaf) ? (
        <ConsoleEmpty title="Unknown leaf" hint="That SSL/TLS sub-page is not on this desk. Use the tabs to open a listed leaf." />
      ) : null}

      {(activeLeaf === 'overview' || activeLeaf === 'certificates' || (activeLeaf === 'hosts' && rows.length === 0)) && hasData ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="app-cert" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Note
            <input className={inputClass} value={createNote} onChange={(event) => setCreateNote(event.target.value)} placeholder="optional label" />
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
              Record certificate
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {hasData && activeLeaf !== 'settings' ? (
        <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter certificates" />
      ) : null}

      {hasData && !error && filtered.length === 0 ? (
        <ConsoleEmpty
          title={activeLeaf === 'hosts' ? 'No hostnames attached' : 'No certificate records'}
          hint={
            activeLeaf === 'hosts'
              ? 'Record a certificate with a hostname, then attach or replace the hostname here. Empty is not a live TLS estate.'
              : 'Record a hostname, then probe the certificate. Empty is not a live TLS estate with zero expiring certs.'
          }
        />
      ) : null}

      {hasData && filtered.length > 0 && activeLeaf === 'overview' ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,22rem)]">
          <CertificateTable rows={filtered} selectedId={selected?.id || null} onSelect={setSelectedId} compact />
          {selected ? (
            <HandshakeDetail
              row={selected}
              days={selectedDays}
              busy={busy}
              onProbe={() => void probeCert()}
              onToggle={() => void toggle()}
            />
          ) : null}
        </div>
      ) : null}

      {hasData && filtered.length > 0 && activeLeaf === 'certificates' ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,22rem)]">
          <CertificateTable rows={filtered} selectedId={selected?.id || null} onSelect={setSelectedId} />
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <HandshakeDetail
                row={selected}
                days={selectedDays}
                busy={busy}
                onProbe={() => void probeCert()}
                onToggle={() => void toggle()}
              />
              <ConsoleBtn variant="danger" disabled={busy} onClick={() => void remove()}>
                Delete
              </ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {hasData && filtered.length > 0 && activeLeaf === 'hosts' ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Record</th>
                  <th className="p-2">Hostname</th>
                  <th className="p-2">DNS</th>
                  <th className="p-2">Addresses</th>
                  <th className="p-2">Certificate</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className={`border-t border-hairline ${row.id === selected?.id ? 'bg-ink-surface' : ''}`}>
                    <td className="p-2">
                      <button type="button" className="font-medium" onClick={() => setSelectedId(row.id)}>
                        {row.name}
                      </button>
                    </td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'hostname') || 'Not attached'}</td>
                    <td className="p-2">{meta(row, 'dnsStatus') || 'Not checked'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'dnsAddresses') || meta(row, 'dnsCnames') || '—'}</td>
                    <td className="p-2">{certStatusOf(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <label className="block text-xs text-text-muted-v4">
                Hostname
                <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
              </label>
              <p className="text-xs text-text-muted-v4">
                Last DNS {meta(selected, 'dnsDetail') || 'not checked yet'}. Attaching a hostname returns certificate status to pending.
              </p>
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn variant="primary" disabled={busy} onClick={() => void attachHost()}>
                  Attach hostname
                </ConsoleBtn>
                <ConsoleBtn disabled={busy} onClick={() => void probeCert()}>
                  Probe certificate
                </ConsoleBtn>
              </div>
              {matchingService ? (
                <ConsoleBtn disabled={busy} onClick={() => void requestPanelCertificate()}>
                  Request panel certificate
                </ConsoleBtn>
              ) : (
                <p className="text-xs text-text-muted-v4">
                  Catalog issuance is not available. Panel request appears when a hosting service domain matches this hostname.
                </p>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'settings' && hasData ? (
        !selected ? (
          error ? null : (
            <ConsoleEmpty title="No certificate settings" hint="Record a certificate on Certificates first. Settings stay on that record." />
          )
        ) : selected ? (
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,22rem)]">
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">
                Record status {selected.status}. Enable and disable change this catalog row. They do not turn TLS on or off at the reverse proxy.
              </p>
              <label className="block text-xs text-text-muted-v4">
                Hostname
                <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
              </label>
              <label className="block text-xs text-text-muted-v4">
                Note
                <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} />
              </label>
              <p className="text-xs text-text-muted-v4">
                Minimum TLS version, cipher policy, and origin certificate upload are not controlled from this desk.
              </p>
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSettings()}>
                  Save settings
                </ConsoleBtn>
                <ConsoleBtn disabled={busy} onClick={() => void toggle()}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn disabled={busy} onClick={() => void probeCert()}>
                  Probe certificate
                </ConsoleBtn>
                <ConsoleBtn variant="danger" disabled={busy} onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">Handshake history</p>
              {events.length === 0 ? (
                <ConsoleEmpty title="No certificate events" hint="Empty stays empty until this record is saved or probed." />
              ) : (
                <ul className="divide-y divide-hairline">
                  {events.map((event, index) => (
                    <li key={event.id || String(index)} className="py-2 text-xs text-text-secondary-v4">
                      {event.action || 'event'} · {event.detail || event.outcome || ''}
                      <span className="mt-1 block text-text-muted-v4">{event.created_at || ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null
      ) : null}
    </div>
  );
}

function CertificateTable({
  rows,
  selectedId,
  onSelect,
  compact = false,
}: {
  rows: DeskRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  compact?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded border border-hairline">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-text-muted-v4">
          <tr>
            <th className="p-2">Name</th>
            <th className="p-2">Hostname</th>
            <th className="p-2">Certificate</th>
            <th className="p-2">Issuer</th>
            <th className="p-2">Expiry</th>
            {compact ? null : <th className="p-2">Record</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={`border-t border-hairline ${row.id === selectedId ? 'bg-ink-surface' : ''}`}>
              <td className="p-2">
                <button type="button" className="font-medium" onClick={() => onSelect(row.id)}>
                  {row.name}
                </button>
              </td>
              <td className="p-2 text-text-muted-v4">{meta(row, 'hostname') || '—'}</td>
              <td className="p-2">{certStatusOf(row)}</td>
              <td className="p-2 text-text-muted-v4">{handshakeIssuer(row) || 'Pending handshake'}</td>
              <td className="p-2 text-text-muted-v4">{handshakeExpiry(row) || '—'}</td>
              {compact ? null : <td className="p-2">{row.status}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HandshakeDetail({
  row,
  days,
  busy,
  onProbe,
  onToggle,
}: {
  row: DeskRow;
  days: number | null;
  busy: boolean;
  onProbe: () => void;
  onToggle: () => void;
}) {
  return (
    <div className="space-y-2 rounded border border-hairline p-3">
      <p className="text-sm font-medium">{row.name}</p>
      <dl className="grid gap-1 text-xs text-text-secondary-v4">
        <div>Hostname {meta(row, 'hostname') || 'not attached'}</div>
        <div>Certificate {certStatusOf(row)}</div>
        <div>Issuer {handshakeIssuer(row) || 'not recorded from a handshake'}</div>
        <div>Subject {meta(row, 'certSubject') || 'not recorded'}</div>
        <div>Expires {handshakeExpiry(row) || 'not recorded'}{days != null ? ` · ${days} days` : ''}</div>
        <div>Fingerprint {meta(row, 'certFingerprint') || 'not recorded'}</div>
        <div>Last check {formatWhen(meta(row, 'lastCheckedAt'))}</div>
        <div>{meta(row, 'certDetail') || 'Certificate stays pending until a TLS handshake succeeds.'}</div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <ConsoleBtn variant="primary" disabled={busy} onClick={onProbe}>
          Probe certificate
        </ConsoleBtn>
        <ConsoleBtn disabled={busy} onClick={onToggle}>
          {row.status === 'disabled' ? 'Enable' : 'Disable'}
        </ConsoleBtn>
      </div>
    </div>
  );
}

export default SslConsole;
