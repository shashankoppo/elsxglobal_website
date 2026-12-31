'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'ssl';
const PATH = '/portal/desk/ssl';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

type PanelService = { id: string; domain: string; hostname: string; status: string };

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

function serviceHost(row: PanelService) {
  return sanitizeHostname(row.domain) || sanitizeHostname(row.hostname);
}

export function SslConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [panelServices, setPanelServices] = useState<PanelService[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [issuer, setIssuer] = useState('');
  const [expiry, setExpiry] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalogRes, purchaseRes] = await Promise.all([
        fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store', credentials: 'include' }),
        fetch('/api/portal/purchases', { cache: 'no-store', credentials: 'include' }),
      ]);
      const json = await catalogRes.json().catch(() => null);
      if (!catalogRes.ok) {
        setRows([]);
        setError(apiErrorMessage(json, 'Certificate records could not be loaded.'));
        return;
      }
      const next = extractDeskRows(json);
      setRows(next);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));

      const purchases = await purchaseRes.json().catch(() => null);
      const listed = Array.isArray(purchases?.services) ? (purchases.services as Array<Record<string, unknown>>) : [];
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
      setRows([]);
      setError('Certificate records could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'issuer')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  const matchingService = useMemo(() => {
    const host = sanitizeHostname(hostname || meta(selected, 'hostname'));
    if (!host) return null;
    return panelServices.find((row) => serviceHost(row) === host) || null;
  }, [hostname, panelServices, selected]);

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setIssuer(meta(selected, 'issuer'));
    setExpiry(meta(selected, 'expiry'));
  }, [selected]);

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
      return false;
    }
    await load();
    return true;
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const host = hostname.trim() ? sanitizeHostname(hostname) : null;
    if (hostname.trim() && !host) {
      setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    const ok = await post({ name: safeName, metadata: { hostname: host || '', issuer, expiry } });
    if (!ok) return;
    setName('');
    setNotice('Certificate notes stored. Catalog has no ACME or CA adapter. Issuer and expiry stay as notes.');
  }

  async function saveFields() {
    if (!selected) return;
    for (const [key, value] of Object.entries({ hostname, issuer, expiry })) {
      const ok = await post({ id: selected.id, action: 'settings', payload: { key, value } });
      if (!ok) return;
    }
    setNotice('Certificate notes saved.');
  }

  async function attachHost() {
    if (!selected) return;
    const host = sanitizeHostname(hostname);
    if (!host) {
      setError('A valid hostname is required.');
      return;
    }
    if (await post({ id: selected.id, action: 'attach_hostname', payload: { hostname: host } })) {
      setNotice(`Hostname ${host} attached to this certificate record.`);
    }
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
    setNotice(`${message} Catalog still has no ACME adapter. Save issuer notes after you confirm the panel result.`);
  }

  async function probeCert() {
    if (!selected) return;
    if (await post({ id: selected.id, action: 'health_check', payload: { hostname: hostname || meta(selected, 'hostname') } })) {
      setNotice('TLS handshake recorded on this certificate.');
    }
  }

  async function toggle() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    if (await post({ id: selected.id, action })) setNotice(`Certificate ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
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

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="SSL/TLS"
        description="Certificate records for hostnames on this account. Probe reads the live TLS handshake. Catalog has no ACME or CA adapter."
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
        provider="tls-issuer"
        detail="Probe runs a TLS handshake against the attached hostname and records issuer, expiry, and cert status. Enable and disable stay on this desk. No ACME or CA adapter issues certificates from catalog."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Certificates" value={loading ? null : rows.length} />
        <HonestMeter label="Live issuer" value={selected && meta(selected, 'certIssuer') ? 1 : null} />
        <HonestMeter
          label="Days to expiry"
          value={
            selected && meta(selected, 'certNotAfter')
              ? Math.round((Date.parse(meta(selected, 'certNotAfter')) - Date.now()) / 86400000)
              : null
          }
        />
        <HonestMeter
          label="Handshake success"
          value={selected && meta(selected, 'handshakeOk') ? (meta(selected, 'handshakeOk') === 'true' ? 1 : 0) : null}
        />
      </div>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/catalog?kind=ssl</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'overview' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="app-cert" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Issuer note
            <input className={inputClass} value={issuer} onChange={(event) => setIssuer(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Expiry note
            <input className={inputClass} value={expiry} onChange={(event) => setExpiry(event.target.value)} />
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
              Record certificate
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter certificates" />
      {loading ? <p className="text-sm text-text-muted-v4">Loading certificates…</p> : null}
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title="No certificate records" hint="Record issuer and expiry notes. Empty is not a live TLS estate with zero expiring certs." />
      ) : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Hostname</th>
                  <th className="p-2">Issuer note</th>
                  <th className="p-2">Expiry note</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">
                      <button type="button" className="font-medium" onClick={() => setSelectedId(row.id)}>
                        {row.name}
                      </button>
                    </td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'hostname') || '—'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'issuer') || '—'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'expiry') || '—'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'certificates' || activeLeaf === 'overview' || activeLeaf === 'settings' || activeLeaf === 'hosts') && (
                <>
                  <label className="block text-xs text-text-muted-v4">
                    Hostname
                    <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Issuer note
                    <input className={inputClass} value={issuer} onChange={(event) => setIssuer(event.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Expiry note
                    <input className={inputClass} value={expiry} onChange={(event) => setExpiry(event.target.value)} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields()}>
                      Save certificate
                    </ConsoleBtn>
                    <ConsoleBtn disabled={busy} onClick={() => void probeCert()}>
                      Probe certificate
                    </ConsoleBtn>
                    {activeLeaf === 'hosts' || activeLeaf === 'overview' ? (
                      <ConsoleBtn disabled={busy} onClick={() => void attachHost()}>
                        Attach hostname
                      </ConsoleBtn>
                    ) : null}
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
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn disabled={busy} onClick={() => void toggle()}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" disabled={busy} onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default SslConsole;
