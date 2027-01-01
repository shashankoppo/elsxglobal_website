'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, Pencil, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { downloadText } from '@/components/domains/domain-analytics';
import {
  DnssecPanel, ForwardingPanel, GluePanel, HealthPanel, TransferProgress, portalTransport, type DomainTransport,
} from '@/components/domains/domain-advanced';
import { DNS_PRESETS, expandPreset, parseZoneFile, relativeHost, toZoneFile, usesDefaultDns, type ZoneRecord } from '@/lib/domains/analytics';

type DnsRecord = { id: string; type: string; host: string; value: string; ttl: number; distance: number };
export type DomainTemplateView = { id: string; kind: 'dns' | 'nameservers'; name: string; records: ZoneRecord[]; nameservers: string[] };
type Tab = 'settings' | 'nameservers' | 'dns' | 'forwarding' | 'dnssec' | 'health' | 'transfer';

const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'CAA'];
const EMPTY_RECORD = { type: 'A', host: '@', value: '', ttl: 7207, distance: 10 };
const INPUT = 'w-full rounded-btn bg-ink border border-hairline px-3 py-2 text-sm text-text-primary-v4';
const VALUE_HINT: Record<string, string> = {
  A: '203.0.113.10', AAAA: '2001:db8::1', CNAME: 'target.example.net', MX: 'mail.example.net',
  TXT: 'v=spf1 include:example.net ~all', SRV: '5 5060 sip.example.net', CAA: '0 issue letsencrypt.org',
};

function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint: string; checked: boolean | null; disabled: boolean; onChange: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-hairline p-4">
      <div>
        <p className="text-sm font-medium text-text-primary-v4">{label}</p>
        <p className="text-xs text-text-muted-v4">{checked == null ? 'Status unknown. Sync to refresh.' : hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked === true}
        aria-label={label}
        disabled={disabled}
        onClick={onChange}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? 'bg-signal' : 'bg-ink-surface-2 border border-hairline'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

export function DomainControls({
  serviceId,
  nameservers,
  locked,
  privacy = null,
  registered,
  onDone,
  domain = '',
  transport = portalTransport,
  templates = [],
  forwardUrl = null,
  forwardType = null,
  privacySupported = true,
  transferring = false,
  connected = true,
  connectedMessage,
}: {
  serviceId: string;
  nameservers: string[];
  locked: boolean | null;
  privacy?: boolean | null;
  registered: boolean;
  onDone: () => void;
  domain?: string;
  transport?: DomainTransport;
  templates?: DomainTemplateView[];
  forwardUrl?: string | null;
  forwardType?: string | null;
  privacySupported?: boolean;
  transferring?: boolean;
  connected?: boolean;
  connectedMessage?: string | null;
}) {
  const postDomain = useCallback(({ action, ...rest }: Record<string, unknown>) => transport(String(action), rest), [transport]);
  const [picked, setPicked] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [zone, setZone] = useState<string | null>(null);
  const [preset, setPreset] = useState('');
  const nsKey = nameservers.join(',');
  const [tab, setTab] = useState<Tab>('settings');
  const [ns, setNs] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [records, setRecords] = useState<DnsRecord[] | null>(null);
  const [dnsError, setDnsError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState(EMPTY_RECORD);
  const [showForm, setShowForm] = useState(false);
  const [recordFilter, setRecordFilter] = useState('');

  useEffect(() => {
    const list = nsKey ? nsKey.split(',') : [];
    setNs(list.length >= 2 ? list : [...list, '', ''].slice(0, 2));
  }, [nsKey, serviceId]);

  useEffect(() => {
    setRecords(null);
    setMessage(null);
    setShowForm(false);
  }, [serviceId]);

  const loadDns = useCallback(async () => {
    setDnsError('');
    try {
      const body = await postDomain({ action: 'dns-list', serviceId });
      setRecords(body.records || []);
    } catch (err) {
      setDnsError(err instanceof Error ? err.message : 'DNS records could not be loaded.');
    }
  }, [serviceId, postDomain]);

  useEffect(() => {
    if (tab === 'dns' && registered && records === null && !dnsError) void loadDns();
  }, [tab, registered, records, dnsError, loadDns]);

  const run = async (action: string, extra: Record<string, unknown> = {}, success?: string) => {
    setBusy(action);
    setMessage(null);
    try {
      const body = await postDomain({ action, serviceId, ...extra });
      setMessage({ ok: true, text: success || body.message || 'Saved.' });
      if (action.startsWith('dns-') || (action === 'template-apply' && tab === 'dns')) {
        const next = body.records || body.data?.records || (Array.isArray(body.data) ? body.data : null);
        if (next) setRecords(next);
        else await loadDns();
        setShowForm(false);
        setPicked([]);
        setZone(null);
      }
      onDone();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'That domain action did not complete.' });
    }
    setBusy('');
  };

  const locked_out = !registered || !connected || Boolean(busy);
  const visibleRecords = (records || []).filter((row) =>
    (!typeFilter || row.type === typeFilter) && (!recordFilter || `${row.type} ${row.host} ${row.value}`.toLowerCase().includes(recordFilter.toLowerCase())),
  );
  const parsedZone = zone ? parseZoneFile(domain, zone) : null;
  const panel = { transport, serviceId, domain };
  const dnsTemplates = templates.filter((t) => t.kind === 'dns');
  const nsTemplates = templates.filter((t) => t.kind === 'nameservers');
  const applyPreset = () => {
    const builtIn = DNS_PRESETS.find((p) => p.id === preset);
    if (builtIn) void run('dns-import', { data: { records: expandPreset(domain, builtIn.records) } });
    else if (preset) void run('template-apply', { templateId: preset });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline">
        <div role="tablist" className="flex gap-1 overflow-x-auto">
          {([['settings', 'Settings'], ['nameservers', 'Nameservers'], ['dns', 'DNS records'], ['forwarding', 'Forwarding'], ['dnssec', 'DNSSEC'], ['health', 'Health'], ['transfer', 'Transfer out']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 ${tab === id ? 'border-signal text-text-primary-v4 font-medium' : 'border-transparent text-text-muted-v4'}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" disabled={Boolean(busy) || !connected} onClick={() => void run('sync', {}, 'Domain details refreshed.')} className="inline-flex items-center gap-1.5 text-xs text-text-secondary-v4 hover:text-text-primary-v4 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${busy === 'sync' ? 'animate-spin' : ''}`} aria-hidden /> Sync
        </button>
      </div>

      {!connected ? (
        <p className="rounded-xl border border-hairline bg-ink-surface p-3 text-sm text-text-secondary-v4">
          {connectedMessage || 'Registrar credentials are missing. Local inventory stays visible. Changes wait until the registrar is connected.'}
        </p>
      ) : null}
      {!registered ? (
        <p className="rounded-xl border border-hairline bg-ink-surface p-3 text-sm text-text-secondary-v4">
          These controls unlock once registration is confirmed. Use Sync to check the latest status.
        </p>
      ) : null}
      {transferring ? <TransferProgress {...panel} /> : null}
      {message ? <p role="status" className={`text-sm ${message.ok ? 'text-emerald-500' : 'text-red-500'}`}>{message.text}</p> : null}

      {tab === 'settings' ? (
        <div className="space-y-3">
          <Toggle label="Transfer lock" hint={locked ? 'Transfers to another registrar are blocked.' : 'This domain can be transferred away.'} checked={locked} disabled={locked_out} onChange={() => {
            if (locked && !window.confirm('Unlock this domain? Transfers away become possible until you lock it again.')) return;
            void run(locked ? 'unlock' : 'lock', {}, locked ? 'Domain unlocked.' : 'Domain locked.');
          }} />
          <Toggle label="WHOIS privacy" hint={!privacySupported ? 'WHOIS privacy is not offered for this extension.' : privacy ? 'Your contact details are hidden where the registry allows it.' : 'Privacy is off for this domain.'} checked={privacy} disabled={locked_out || (!privacySupported && !privacy)} onChange={() => void run(privacy ? 'privacy-off' : 'privacy-on', {}, privacy ? 'WHOIS privacy turned off.' : 'WHOIS privacy turned on.')} />
        </div>
      ) : null}

      {tab === 'nameservers' ? (
        <>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run('nameservers', { nameservers: ns.map((v) => v.trim()).filter(Boolean) }, 'Nameservers updated.');
          }}
        >
          <p className="text-sm text-text-secondary-v4">Changing nameservers moves DNS for this domain. Changes can take time to spread.</p>
          {nsTemplates.length ? (
            <select aria-label="Use a nameserver template" value="" onChange={(e) => { const t = nsTemplates.find((x) => x.id === e.target.value); if (t) setNs(t.nameservers); }} className={INPUT}>
              <option value="">Fill from a template…</option>
              {nsTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          ) : null}
          {ns.map((value, index) => (
            <div key={index} className="flex gap-2">
              <input aria-label={`Nameserver ${index + 1}`} value={value} onChange={(e) => setNs(ns.map((v, i) => (i === index ? e.target.value : v)))} placeholder={`ns${index + 1}.example.net`} className={INPUT} />
              {ns.length > 2 ? (
                <button type="button" aria-label={`Remove nameserver ${index + 1}`} onClick={() => setNs(ns.filter((_, i) => i !== index))} className="v4-btn-secondary px-3"><Trash2 className="h-4 w-4" /></button>
              ) : null}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {ns.length < 13 ? <button type="button" onClick={() => setNs([...ns, ''])} className="v4-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-sm"><Plus className="h-4 w-4" /> Add nameserver</button> : null}
            <button type="submit" disabled={locked_out || ns.filter((v) => v.trim()).length < 2} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-50">{busy === 'nameservers' ? 'Saving' : 'Save nameservers'}</button>
          </div>
        </form>
        {registered && domain ? <GluePanel {...panel} /> : null}
        </>
      ) : null}

      {tab === 'forwarding' && registered ? <ForwardingPanel {...panel} forwardUrl={forwardUrl} forwardType={forwardType} onDone={onDone} /> : null}
      {tab === 'dnssec' && registered ? <DnssecPanel {...panel} /> : null}
      {tab === 'health' ? <HealthPanel {...panel} /> : null}

      {tab === 'dns' ? (
        <div className="space-y-3">
          <p className={`text-sm ${nameservers.length && !usesDefaultDns(nameservers) ? 'text-amber-500' : 'text-text-secondary-v4'}`}>
            {nameservers.length && !usesDefaultDns(nameservers)
              ? 'This domain uses custom nameservers, so records here are not live until you switch back to the default nameservers.'
              : 'These records apply while the domain uses the default registrar nameservers.'}
          </p>
          {dnsError ? (
            <div className="rounded-xl border border-hairline p-3 text-sm text-text-secondary-v4 flex items-center justify-between gap-3">
              {dnsError}
              <button type="button" onClick={() => void loadDns()} className="text-signal">Retry</button>
            </div>
          ) : null}
          {registered && records === null && !dnsError ? <p className="text-sm text-text-muted-v4">Loading records…</p> : null}
          {records ? (
            <>
              <div className="flex flex-wrap gap-2">
                <input aria-label="Filter records" value={recordFilter} onChange={(e) => setRecordFilter(e.target.value)} placeholder="Filter records" className={`${INPUT} flex-1 min-w-[160px]`} />
                <select aria-label="Filter by type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={`${INPUT} !w-auto`}>
                  <option value="">All types</option>
                  {DNS_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
                <button type="button" disabled={locked_out} onClick={() => { setEditing(null); setDraft(EMPTY_RECORD); setShowForm(true); }} className="v4-btn-primary inline-flex items-center gap-1 px-3 py-2 text-sm disabled:opacity-50"><Plus className="h-4 w-4" /> Add record</button>
              </div>
              {domain ? (
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="DNS template" value={preset} onChange={(e) => setPreset(e.target.value)} className={`${INPUT} !w-auto max-w-full`}>
                    <option value="">Apply a template…</option>
                    {DNS_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    {dnsTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  {preset ? <button type="button" disabled={Boolean(busy)} onClick={applyPreset} className="v4-btn-secondary px-3 py-2 text-sm disabled:opacity-50">Apply</button> : null}
                  <button type="button" onClick={() => setZone(zone == null ? '' : null)} className="v4-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-sm"><Upload className="h-4 w-4" /> Import</button>
                  <button type="button" onClick={() => downloadText(`${domain}.zone`, toZoneFile(domain, records))} className="v4-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-sm"><Download className="h-4 w-4" /> Export</button>
                  {transport === portalTransport && records.length ? (
                    <button type="button" disabled={Boolean(busy)} onClick={() => {
                      const name = window.prompt('Template name');
                      if (name?.trim()) void run('template-save', { template: { kind: 'dns', name, records: records.slice(0, 50).map((r) => ({ ...r, host: relativeHost(r.host, domain), value: r.value.split(domain).join('{domain}') })) } });
                    }} className="v4-btn-secondary px-3 py-2 text-sm">Save as template</button>
                  ) : null}
                  {picked.length ? (
                    <button type="button" disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Delete ${picked.length} records?`)) void run('dns-bulk-delete', { data: { recordIds: picked } }); }} className="v4-btn-secondary px-3 py-2 text-sm text-red-500">Delete {picked.length}</button>
                  ) : null}
                </div>
              ) : null}
              {preset && DNS_PRESETS.find((p) => p.id === preset) ? <p className="text-xs text-text-muted-v4">{DNS_PRESETS.find((p) => p.id === preset)!.hint}</p> : null}
              {zone != null ? (
                <div className="space-y-2 rounded-xl border border-hairline bg-ink-surface p-3">
                  <textarea aria-label="Zone file" rows={6} value={zone} onChange={(e) => setZone(e.target.value)} placeholder={'@ 3600 IN A 203.0.113.10\nwww 3600 IN CNAME example.com.'} className={`${INPUT} font-mono text-xs`} />
                  <input type="file" accept=".txt,.zone,text/plain" aria-label="Upload zone file" className="text-xs" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setZone((await f.text()).slice(0, 50000)); }} />
                  {parsedZone ? <p className="text-xs text-text-muted-v4">{parsedZone.records.length} records found{parsedZone.skipped.length ? `, ${parsedZone.skipped.length} lines skipped` : ''}. Existing duplicates are skipped.</p> : null}
                  <button type="button" disabled={Boolean(busy) || !parsedZone?.records.length} onClick={() => void run('dns-import', { data: { records: parsedZone!.records.slice(0, 50) } })} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-50">Import records</button>
                </div>
              ) : null}
              {showForm ? (
                <form
                  className="grid gap-2 rounded-xl border border-hairline bg-ink-surface p-3 sm:grid-cols-6"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(editing ? 'dns-update' : 'dns-add', { recordId: editing || undefined, record: draft });
                  }}
                >
                  <select aria-label="Record type" disabled={Boolean(editing)} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} className={`${INPUT} sm:col-span-1`}>
                    {DNS_TYPES.map((type) => <option key={type}>{type}</option>)}
                  </select>
                  <input aria-label="Host" value={draft.host} onChange={(e) => setDraft({ ...draft, host: e.target.value })} placeholder="@ or www" className={`${INPUT} sm:col-span-2`} />
                  <input aria-label="Value" required value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} placeholder={VALUE_HINT[draft.type] || 'Value'} className={`${INPUT} sm:col-span-3`} />
                  <label className="text-xs text-text-muted-v4 sm:col-span-2">TTL (seconds)
                    <input type="number" min={60} max={2592000} value={draft.ttl} onChange={(e) => setDraft({ ...draft, ttl: Number(e.target.value) })} className={`${INPUT} mt-1`} />
                  </label>
                  {draft.type === 'MX' ? (
                    <label className="text-xs text-text-muted-v4 sm:col-span-2">Priority
                      <input type="number" min={0} max={65535} value={draft.distance} onChange={(e) => setDraft({ ...draft, distance: Number(e.target.value) })} className={`${INPUT} mt-1`} />
                    </label>
                  ) : null}
                  <div className="flex items-end gap-2 sm:col-span-6">
                    <button type="submit" disabled={Boolean(busy)} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-50">{busy ? 'Saving' : 'Save record'}</button>
                    <button type="button" onClick={() => setShowForm(false)} className="v4-btn-secondary px-4 py-2 text-sm">Cancel</button>
                  </div>
                </form>
              ) : null}
              <div className="overflow-x-auto rounded-xl border border-hairline">
                <table className="w-full text-sm">
                  <thead className="bg-ink-surface text-xs text-text-muted-v4">
                    <tr>
                      <th className="w-8 px-3 py-2"><input type="checkbox" aria-label="Select all records" checked={picked.length > 0 && visibleRecords.slice(0, 50).every((r) => picked.includes(r.id))} onChange={(e) => setPicked(e.target.checked ? visibleRecords.slice(0, 50).map((r) => r.id) : [])} /></th>
                      <th className="px-3 py-2 text-left font-medium">Type</th>
                      <th className="px-3 py-2 text-left font-medium">Host</th>
                      <th className="px-3 py-2 text-left font-medium">Value</th>
                      <th className="px-3 py-2 text-left font-medium">TTL</th>
                      <th className="px-3 py-2"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {visibleRecords.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2"><input type="checkbox" aria-label={`Select ${row.type} ${row.host}`} checked={picked.includes(row.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, row.id].slice(0, 50) : p.filter((id) => id !== row.id)))} /></td>
                        <td className="px-3 py-2 font-medium">{row.type}</td>
                        <td className="px-3 py-2 break-all">{domain ? relativeHost(row.host, domain) : row.host}</td>
                        <td className="px-3 py-2 break-all max-w-xs">{row.type === 'MX' ? `${row.distance} ` : ''}{row.value}</td>
                        <td className="px-3 py-2 text-text-muted-v4">{row.ttl}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-right">
                          <button type="button" aria-label={`Edit ${row.type} record ${row.host}`} onClick={() => { setEditing(row.id); setDraft({ type: row.type, host: row.host, value: row.value, ttl: row.ttl || 7207, distance: row.distance || 10 }); setShowForm(true); }} className="p-1.5 text-text-secondary-v4 hover:text-text-primary-v4"><Pencil className="h-4 w-4" /></button>
                          <button type="button" aria-label={`Delete ${row.type} record ${row.host}`} disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Delete the ${row.type} record for ${row.host}?`)) void run('dns-delete', { recordId: row.id }); }} className="p-1.5 text-text-secondary-v4 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                    {visibleRecords.length === 0 ? <tr><td colSpan={6} className="px-3 py-6 text-center text-text-muted-v4">No records found.</td></tr> : null}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {tab === 'transfer' ? (
        <div className="space-y-3 rounded-xl border border-hairline p-4">
          <p className="text-sm text-text-secondary-v4">
            To move this domain to another provider, unlock it and request the transfer code. The code is emailed to the domain&apos;s administrative contact.
          </p>
          {locked ? (
            <button type="button" disabled={locked_out} onClick={() => {
              if (!window.confirm('Unlock this domain? Transfers away become possible until you lock it again.')) return;
              void run('unlock', {}, 'Domain unlocked. You can now request the transfer code.');
            }} className="v4-btn-secondary px-4 py-2 text-sm disabled:opacity-50">Unlock domain</button>
          ) : (
            <button type="button" disabled={locked_out} onClick={() => void run('email-auth-code')} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-50">{busy === 'email-auth-code' ? 'Sending' : 'Email transfer code'}</button>
          )}
        </div>
      ) : null}
    </div>
  );
}
