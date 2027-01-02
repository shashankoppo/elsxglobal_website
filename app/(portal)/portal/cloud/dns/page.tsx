'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Globe, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { DNS_RECORD_TYPES } from '@/lib/dns/records';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'dns';

type Zone = {
  id: string;
  domain: string;
  status: string;
  dnssec: string;
  nameservers: string[];
  recordCount: number;
};

type DnsRecord = {
  id: string;
  zoneId: string;
  type: string;
  name: string;
  fqdn: string;
  content: string;
  ttl: number;
  priority?: number;
  status: string;
};

type RecordForm = {
  id?: string;
  type: string;
  name: string;
  content: string;
  ttl: string;
  priority: string;
};

type PendingMutation =
  | { action: 'create_zone'; domain: string; intentId: string }
  | { action: 'create_record' | 'update_record'; record: RecordForm & { zoneId: string }; intentId: string }
  | { action: 'delete_record'; id: string; intentId: string }
  | { action: 'delete_zone'; zoneId: string; intentId: string }
  | { action: 'enable_dnssec' | 'disable_dnssec'; zoneId: string; intentId: string };

const EMPTY_FORM: RecordForm = { type: 'A', name: '', content: '', ttl: '300', priority: '10' };

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string }; checkout?: string };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function gatewayPayload(json: Record<string, unknown>): ActionExecutionResult | null {
  const data = (json.data || json) as ActionExecutionResult & { gateway?: ActionExecutionResult };
  if (data?.status && data.status !== 'executed') return data;
  if (data?.gateway?.status && data.gateway.status !== 'executed') return data.gateway;
  return null;
}

export default function DNSManagementPage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [records, setRecords] = useState<DnsRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoneSearch, setZoneSearch] = useState('');
  const [recordSearch, setRecordSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backendTitle, setBackendTitle] = useState('VaultDNS');
  const [backendDetail, setBackendDetail] = useState('');
  const [backendConfigured, setBackendConfigured] = useState(false);
  const [backendReachable, setBackendReachable] = useState<boolean | null>(null);
  const [probeFailed, setProbeFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreateZone, setShowCreateZone] = useState(false);
  const [newDomain, setNewDomain] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<RecordForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);
  const [dnssecDs, setDnssecDs] = useState<string[]>([]);
  const [dnssecDnskey, setDnssecDnskey] = useState<string[]>([]);

  const selected = zones.find((z) => z.id === selectedId) || null;

  const loadDesk = useCallback(async (zoneId?: string | null, opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError('');
    try {
      const params = zoneId ? `?zone=${encodeURIComponent(zoneId)}` : '';
      const res = await fetch(`/api/cloud/dns${params}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setZones([]);
        setRecords([]);
        setDnssecDs([]);
        setDnssecDnskey([]);
        setError(apiError(json, 'DNS could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const nextZones = Array.isArray(data.zones) ? data.zones : [];
      setZones(nextZones);
      setRecords(Array.isArray(data.records) ? data.records : []);
      setDnssecDs(Array.isArray(data.dnssec?.ds) ? data.dnssec.ds : []);
      setDnssecDnskey(Array.isArray(data.dnssec?.dnskey) ? data.dnssec.dnskey : []);
      setBackendTitle(data.backend?.title || 'VaultDNS');
      setBackendDetail(data.backend?.detail || '');
      setBackendConfigured(Boolean(data.backend?.configured));
      setBackendReachable(typeof data.backend?.reachable === 'boolean' ? data.backend.reachable : null);
      setProbeFailed(Boolean(data.backend?.probeFailed) || (Boolean(data.backend?.configured) && data.backend?.reachable === false));
      setSelectedId((prev) => {
        const wanted = zoneId || prev;
        if (wanted && nextZones.some((z: Zone) => z.id === wanted)) return wanted;
        return data.activeZoneId || nextZones[0]?.id || null;
      });
    } catch {
      setZones([]);
      setRecords([]);
      setDnssecDs([]);
      setDnssecDnskey([]);
      setError('DNS could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useDeskSync({ path: '/portal/cloud/dns', onRemoteChange: () => void loadDesk(selectedId, { silent: true }) });

  useEffect(() => {
    void loadDesk(selectedId);
  }, [loadDesk, selectedId]);

  const filteredZones = useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    if (!q) return zones;
    return zones.filter((z) => z.domain.includes(q) || z.id.includes(q));
  }, [zones, zoneSearch]);

  const totalRecords = useMemo(() => zones.reduce((sum, zone) => sum + (zone.recordCount || 0), 0), [zones]);

  const filteredRecords = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (!q) return true;
      return [r.type, r.name, r.fqdn, r.content, String(r.ttl)].some((v) => v.toLowerCase().includes(q));
    });
  }, [records, recordSearch, typeFilter]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (
    payload: Record<string, unknown>,
    confirmationToken?: string,
    intentId?: string,
    stepUpAuthToken?: string
  ) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/dns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options:
            confirmationToken || intentId || stepUpAuthToken
              ? { confirmationToken, intentId, stepUpAuthToken }
              : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a DNS plan before creating a zone or record.'));
        return false;
      }
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The DNS change was not saved.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The DNS change was not saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createZone = async (domain: string, confirmationToken?: string, intentId?: string, stepUpAuthToken?: string) => {
    const result = await mutate({ action: 'create_zone', zone: { domain } }, confirmationToken, intentId, stepUpAuthToken);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'create_zone', domain, intentId: result.intentId });
      return;
    }
    if (!result) return;
    setShowCreateZone(false);
    setNewDomain('');
    setNotice(`Zone ${domain} saved as inventory.`);
    const createdId = (result as { zone?: Zone }).zone?.id;
    await loadDesk(createdId || selectedId);
  };

  const saveRecord = async (confirmationToken?: string, intentId?: string, stepUpAuthToken?: string) => {
    if (!selected) return;
    setFormError('');
    const payload = {
      action: form.id ? 'update_record' : 'create_record',
      record: {
        id: form.id,
        zoneId: selected.id,
        type: form.type,
        name: form.name,
        content: form.content,
        ttl: Number(form.ttl),
        priority: form.type === 'MX' || form.type === 'SRV' ? Number(form.priority) : undefined,
      },
    };
    const result = await mutate(payload, confirmationToken, intentId, stepUpAuthToken);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({
        action: form.id ? 'update_record' : 'create_record',
        record: { ...form, zoneId: selected.id },
        intentId: result.intentId,
      });
      return;
    }
    if (!result) {
      setFormError('The record was not saved. Check type, name, content, and TTL.');
      return;
    }
    setFormOpen(false);
    setForm(EMPTY_FORM);
    setNotice(form.id ? 'Record updated.' : 'Record saved.');
    await loadDesk(selected.id);
  };

  const deleteRecord = async (id: string, confirmationToken?: string, intentId?: string, stepUpAuthToken?: string) => {
    if (!selected) return;
    if (!confirmationToken && !stepUpAuthToken && !window.confirm('Delete this DNS record from inventory?')) return;
    const result = await mutate({ action: 'delete_record', record: { id } }, confirmationToken, intentId, stepUpAuthToken);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete_record', id, intentId: result.intentId });
      return;
    }
    if (!result) return;
    setNotice('Record deleted.');
    await loadDesk(selected.id);
  };

  const deleteZone = async (confirmationToken?: string, intentId?: string, stepUpAuthToken?: string) => {
    if (!selected) return;
    if (!confirmationToken && !stepUpAuthToken && !window.confirm(`Delete zone ${selected.domain} and its records from inventory?`)) return;
    const result = await mutate({ action: 'delete_zone', zone: { id: selected.id } }, confirmationToken, intentId, stepUpAuthToken);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete_zone', zoneId: selected.id, intentId: result.intentId });
      return;
    }
    if (!result) return;
    setNotice(`Deleted zone ${selected.domain}.`);
    setSelectedId(null);
    await loadDesk();
  };

  const toggleDnssec = async (enable: boolean, confirmationToken?: string, intentId?: string, stepUpAuthToken?: string) => {
    if (!selected) return;
    const result = await mutate(
      { action: enable ? 'enable_dnssec' : 'disable_dnssec', zone: selected.id },
      confirmationToken,
      intentId,
      stepUpAuthToken
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: enable ? 'enable_dnssec' : 'disable_dnssec', zoneId: selected.id, intentId: result.intentId });
      return;
    }
    if (!result) return;
    const ds = Array.isArray((result as { ds?: unknown }).ds) ? ((result as { ds: string[] }).ds) : [];
    setNotice(
      enable
        ? ds.length
          ? `DNSSEC enabled. Publish these DS records at the registrar: ${ds.join(' | ')}`
          : 'DNSSEC enabled. Copy the DS records from the adapter before registrar setup.'
        : 'DNSSEC disabled.'
    );
    await loadDesk(selected.id);
  };

  const confirmPending = async (token: string, kind: 'tier1' | 'tier2' = 'tier1') => {
    if (!pending) return;
    const intentId = pending.intentId || gatewayResult?.intentId;
    const confirmationToken = kind === 'tier1' ? token : undefined;
    const stepUpAuthToken = kind === 'tier2' ? token : undefined;
    if (pending.action === 'create_zone') await createZone(pending.domain, confirmationToken, intentId, stepUpAuthToken);
    if (pending.action === 'create_record' || pending.action === 'update_record') {
      setForm(pending.record);
      await saveRecord(confirmationToken, intentId, stepUpAuthToken);
    }
    if (pending.action === 'delete_record') await deleteRecord(pending.id, confirmationToken, intentId, stepUpAuthToken);
    if (pending.action === 'delete_zone') await deleteZone(confirmationToken, intentId, stepUpAuthToken);
    if (pending.action === 'enable_dnssec') await toggleDnssec(true, confirmationToken, intentId, stepUpAuthToken);
    if (pending.action === 'disable_dnssec') await toggleDnssec(false, confirmationToken, intentId, stepUpAuthToken);
    setPending(null);
    setGatewayOpen(false);
  };

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="Managed DNS"
        description="Create zones and records for this account. Public resolution follows nameserver delegation. Publication happens only when VaultDNS is configured and the registrar delegates."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'DNS' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk(selectedId)} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={() => setShowCreateZone(true)}>
              <Plus className="h-3.5 w-3.5" /> Add zone
            </ConsoleBtn>
          </>
        }
      />

      <ProductConnect product="dns" resource={selected?.domain} />

      <ProviderStatusBanner
        connected={backendConfigured && !probeFailed}
        provider="PowerDNS"
        detail={
          probeFailed
            ? 'PowerDNS is configured but the health probe failed. Account zones and records still load from inventory.'
            : backendDetail || 'PowerDNS status is loading. Account records stay visible.'
        }
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Zones" value={zones.length} />
        <HonestMeter label="Records" value={totalRecords} />
        <HonestMeter label="Adapter" value={backendConfigured ? (probeFailed ? 'Probe failed' : 'Configured') : 'Not configured'} />
        <HonestMeter label="Reachable" value={backendReachable == null ? null : backendReachable ? 'Yes' : 'No'} />
      </div>
      <p className="text-xs text-text-muted-v4">
        DNS help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
      </p>

      <ConsoleStatStrip
        items={[
          { label: 'Zones', value: zones.length },
          { label: 'Records', value: totalRecords },
          { label: 'Backend', value: backendConfigured ? 'Configured' : 'Inventory only', tone: backendConfigured ? 'good' : 'warn' },
          { label: 'DNSSEC', value: selected?.dnssec === 'active' ? 'Active' : 'Not signed' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backendTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">{backendDetail || 'Loading DNS backend status…'}</p>
      </div>

      {error ? <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div> : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={zoneSearch} onSearchChange={setZoneSearch} searchPlaceholder="Filter zones" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading zones
            </div>
          ) : filteredZones.length === 0 ? (
            <ConsoleEmpty
              title={zones.length === 0 ? 'No zones yet' : 'No zones match this filter'}
              hint="Add a domain after a DNS plan is on the account."
              action={
                zones.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreateZone(true)}>
                    Add zone
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="space-y-2">
              {filteredZones.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => setSelectedId(zone.id)}
                  className={`w-full text-left p-3 rounded-xl border ${
                    selectedId === zone.id ? 'border-signal bg-signal/5' : 'border-hairline bg-ink-surface'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold font-mono truncate text-text-primary-v4">{zone.domain}</p>
                      <p className="text-[11px] text-text-muted-v4 mt-0.5">{zone.status.replace(/_/g, ' ')}</p>
                    </div>
                    <p className="text-[11px] text-text-muted-v4 shrink-0">{zone.recordCount} records</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a zone" hint="Choose a zone to edit records, copy names, and review nameserver next steps." />
          ) : (
            <>
              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-signal" />
                      <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.domain}</h2>
                    </div>
                    <p className="text-[11px] text-text-muted-v4 mt-1">
                      {selected.status.replace(/_/g, ' ')} · DNSSEC {selected.dnssec}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn onClick={() => void copyText('zone', selected.domain)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'zone' ? 'Copied zone' : 'Copy zone'}
                    </ConsoleBtn>
                    <ConsoleBtn
                      variant="primary"
                      onClick={() => {
                        setForm(EMPTY_FORM);
                        setFormError('');
                        setFormOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add record
                    </ConsoleBtn>
                    <ConsoleBtn
                      onClick={() => void toggleDnssec(selected.dnssec !== 'active')}
                      disabled={busy}
                    >
                      {selected.dnssec === 'active' ? 'Disable DNSSEC' : 'Enable DNSSEC'}
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" onClick={() => void deleteZone()} disabled={busy}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete zone
                    </ConsoleBtn>
                  </div>
                </div>

                {selected.dnssec === 'active' && (dnssecDs.length > 0 || dnssecDnskey.length > 0) ? (
                  <div className="rounded-lg border border-hairline bg-ink px-3 py-2 space-y-1">
                    <p className="text-[11px] font-semibold text-text-primary-v4">Publish DS records at the registrar</p>
                    {dnssecDs.map((row) => (
                      <p key={row} className="text-[11px] font-mono text-text-secondary-v4 break-all">{row}</p>
                    ))}
                    {dnssecDnskey.map((row) => (
                      <p key={row} className="text-[11px] font-mono text-text-muted-v4 break-all">{row}</p>
                    ))}
                  </div>
                ) : null}

                <div className="rounded-lg border border-hairline bg-ink px-3 py-2">
                  <p className="text-[11px] font-semibold text-text-primary-v4">Nameserver next step</p>
                  {selected.nameservers.length > 0 ? (
                    <ul className="mt-1 space-y-1">
                      {selected.nameservers.map((ns) => (
                        <li key={ns} className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-secondary-v4">
                          <span>{ns}</span>
                          <button type="button" className="text-signal" onClick={() => void copyText(ns, ns)}>
                            {copied === ns ? 'Copied' : 'Copy'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-text-secondary-v4 mt-1">
                      No nameservers are issued on this zone yet. Staff will provide delegation targets after VaultDNS is configured.
                    </p>
                  )}
                  <p className="text-[11px] text-text-muted-v4 mt-2">
                    Listed names are inventory values until the registrar delegates and VaultDNS is serving the zone. Help:{' '}
                    <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>
                      {CONTACT.email.support}
                    </a>
                    {' · '}
                    <Link href="/vaulthost/kb/transfer-dns-godaddy" className="text-signal">
                      DNS transfer notes
                    </Link>
                  </p>
                </div>
              </div>

              <ConsoleToolbar search={recordSearch} onSearchChange={setRecordSearch} searchPlaceholder="Filter records">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="rounded-lg border border-hairline bg-ink-surface px-2 py-1.5 text-xs text-text-primary-v4"
                  aria-label="Filter by type"
                >
                  <option value="all">All types</option>
                  {DNS_RECORD_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </ConsoleToolbar>

              {loading ? (
                <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading records
                </div>
              ) : filteredRecords.length === 0 ? (
                <ConsoleEmpty
                  title={records.length === 0 ? 'This zone has no records' : 'No records match this filter'}
                  hint="Add an A, CNAME, MX, or TXT record. Status stays inventory until VaultDNS is configured."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-hairline">
                  <table className="w-full text-xs">
                    <thead className="bg-ink-surface text-text-muted-v4">
                      <tr>
                        <th className="text-left font-medium px-3 py-2">Type</th>
                        <th className="text-left font-medium px-3 py-2">Name</th>
                        <th className="text-left font-medium px-3 py-2">Content</th>
                        <th className="text-left font-medium px-3 py-2">TTL</th>
                        <th className="text-left font-medium px-3 py-2">Status</th>
                        <th className="text-right font-medium px-3 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecords.map((rec) => (
                        <tr key={rec.id} className="border-t border-hairline">
                          <td className="px-3 py-2 font-mono text-signal">{rec.type}</td>
                          <td className="px-3 py-2 font-mono text-text-primary-v4">
                            <button type="button" className="hover:underline" onClick={() => void copyText(`n-${rec.id}`, rec.fqdn)}>
                              {rec.name}
                            </button>
                            {copied === `n-${rec.id}` ? <span className="ml-1 text-text-muted-v4">copied</span> : null}
                          </td>
                          <td className="px-3 py-2 font-mono text-text-secondary-v4 max-w-xs truncate">
                            <button type="button" className="hover:underline" onClick={() => void copyText(`c-${rec.id}`, rec.content)}>
                              {rec.priority != null && rec.type === 'MX' ? `${rec.priority} ` : ''}
                              {rec.content}
                            </button>
                          </td>
                          <td className="px-3 py-2 text-text-muted-v4">{rec.ttl}s</td>
                          <td className="px-3 py-2 text-text-muted-v4">{rec.status} · DNS-only</td>
                          <td className="px-3 py-2">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                className="text-signal"
                                onClick={() => {
                                  setForm({
                                    id: rec.id,
                                    type: rec.type,
                                    name: rec.name,
                                    content: rec.content,
                                    ttl: String(rec.ttl),
                                    priority: String(rec.priority ?? 10),
                                  });
                                  setFormError('');
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5 inline" /> Edit
                              </button>
                              <button type="button" className="text-red-400" onClick={() => void deleteRecord(rec.id)}>
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showCreateZone ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void createZone(newDomain);
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Add zone</h3>
            <label className="block text-xs text-text-secondary-v4">
              Domain
              <input
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="example.com"
              />
            </label>
            <p className="text-[11px] text-text-muted-v4">The zone is stored for this account. It is not live DNS until delegation is complete.</p>
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowCreateZone(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                Save zone
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {formOpen && selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-lg rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveRecord();
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">{form.id ? 'Edit record' : 'Add record'}</h3>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-text-secondary-v4">
                Type
                <select
                  value={form.type}
                  onChange={(e) => setForm((prev) => ({ ...prev, type: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                >
                  {DNS_RECORD_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-text-secondary-v4">
                TTL (seconds)
                <input
                  value={form.ttl}
                  onChange={(e) => setForm((prev) => ({ ...prev, ttl: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                />
              </label>
            </div>
            <label className="block text-xs text-text-secondary-v4">
              Name
              <input
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                required
                placeholder="@ or www"
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Content
              <input
                value={form.content}
                onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                required
                placeholder={form.type === 'A' ? '203.0.113.10' : 'target.example.com'}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              />
            </label>
            {form.type === 'MX' || form.type === 'SRV' ? (
              <label className="block text-xs text-text-secondary-v4">
                Priority
                <input
                  value={form.priority}
                  onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                />
              </label>
            ) : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setFormOpen(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                Save record
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {gatewayOpen && gatewayResult ? (
        <ActionConfirmationModal
          isOpen={gatewayOpen}
          result={gatewayResult}
          onClose={() => {
            setGatewayOpen(false);
            setPending(null);
          }}
          onConfirmTier1={(token) => confirmPending(token, 'tier1')}
          onVerifyTier2={(token) => confirmPending(token, 'tier2')}
        />
      ) : null}
    </div>
  );
}
