'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';

type DnsRecord = { id: string; type: string; host: string; value: string; ttl: number; distance: number };
type Tab = 'settings' | 'nameservers' | 'dns' | 'transfer';

const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'CAA'];
const EMPTY_RECORD = { type: 'A', host: '@', value: '', ttl: 7207, distance: 10 };
const INPUT = 'w-full rounded-btn bg-ink border border-hairline px-3 py-2 text-sm text-text-primary-v4';

async function postDomain(payload: Record<string, unknown>) {
  const res = await fetch('/api/portal/domains/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string; records?: DnsRecord[] | null };
  if (!res.ok) throw new Error(body.error || 'That domain action did not complete.');
  return body;
}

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
}: {
  serviceId: string;
  nameservers: string[];
  locked: boolean | null;
  privacy?: boolean | null;
  registered: boolean;
  onDone: () => void;
}) {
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
  }, [serviceId]);

  useEffect(() => {
    if (tab === 'dns' && registered && records === null && !dnsError) void loadDns();
  }, [tab, registered, records, dnsError, loadDns]);

  const run = async (action: string, extra: Record<string, unknown> = {}, success?: string) => {
    setBusy(action);
    setMessage(null);
    try {
      const body = await postDomain({ action, serviceId, ...extra });
      setMessage({ ok: true, text: success || body.message || 'Saved.' });
      if (action.startsWith('dns-')) {
        if (body.records) setRecords(body.records);
        else await loadDns();
        setShowForm(false);
      }
      onDone();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'That domain action did not complete.' });
    }
    setBusy('');
  };

  const locked_out = !registered || Boolean(busy);
  const visibleRecords = (records || []).filter((row) =>
    !recordFilter || `${row.type} ${row.host} ${row.value}`.toLowerCase().includes(recordFilter.toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline">
        <div role="tablist" className="flex gap-1 overflow-x-auto">
          {([['settings', 'Settings'], ['nameservers', 'Nameservers'], ['dns', 'DNS records'], ['transfer', 'Transfer out']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 ${tab === id ? 'border-signal text-text-primary-v4 font-medium' : 'border-transparent text-text-muted-v4'}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" disabled={Boolean(busy)} onClick={() => void run('sync', {}, 'Domain details refreshed.')} className="inline-flex items-center gap-1.5 text-xs text-text-secondary-v4 hover:text-text-primary-v4 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${busy === 'sync' ? 'animate-spin' : ''}`} aria-hidden /> Sync
        </button>
      </div>

      {!registered ? (
        <p className="rounded-xl border border-hairline bg-ink-surface p-3 text-sm text-text-secondary-v4">
          These controls unlock once registration is confirmed. Use Sync to check the latest status.
        </p>
      ) : null}
      {message ? <p role="status" className={`text-sm ${message.ok ? 'text-emerald-500' : 'text-red-500'}`}>{message.text}</p> : null}

      {tab === 'settings' ? (
        <div className="space-y-3">
          <Toggle label="Transfer lock" hint={locked ? 'Transfers to another registrar are blocked.' : 'This domain can be transferred away.'} checked={locked} disabled={locked_out} onChange={() => void run(locked ? 'unlock' : 'lock', {}, locked ? 'Domain unlocked.' : 'Domain locked.')} />
          <Toggle label="WHOIS privacy" hint={privacy ? 'Your contact details are hidden where the registry allows it.' : 'Privacy is off for this domain.'} checked={privacy} disabled={locked_out} onChange={() => void run(privacy ? 'privacy-off' : 'privacy-on', {}, privacy ? 'WHOIS privacy turned off.' : 'WHOIS privacy turned on.')} />
        </div>
      ) : null}

      {tab === 'nameservers' ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run('nameservers', { nameservers: ns.map((v) => v.trim()).filter(Boolean) }, 'Nameservers updated.');
          }}
        >
          <p className="text-sm text-text-secondary-v4">Changing nameservers moves DNS for this domain. Changes can take time to spread.</p>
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
      ) : null}

      {tab === 'dns' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">These records apply while the domain uses the default registrar nameservers.</p>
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
                <button type="button" onClick={() => { setEditing(null); setDraft(EMPTY_RECORD); setShowForm(true); }} className="v4-btn-primary inline-flex items-center gap-1 px-3 py-2 text-sm"><Plus className="h-4 w-4" /> Add record</button>
              </div>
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
                  <input aria-label="Value" required value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} placeholder="Value" className={`${INPUT} sm:col-span-3`} />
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
                        <td className="px-3 py-2 font-medium">{row.type}</td>
                        <td className="px-3 py-2 break-all">{row.host}</td>
                        <td className="px-3 py-2 break-all max-w-xs">{row.type === 'MX' ? `${row.distance} ` : ''}{row.value}</td>
                        <td className="px-3 py-2 text-text-muted-v4">{row.ttl}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-right">
                          <button type="button" aria-label={`Edit ${row.type} record ${row.host}`} onClick={() => { setEditing(row.id); setDraft({ type: row.type, host: row.host, value: row.value, ttl: row.ttl || 7207, distance: row.distance || 10 }); setShowForm(true); }} className="p-1.5 text-text-secondary-v4 hover:text-text-primary-v4"><Pencil className="h-4 w-4" /></button>
                          <button type="button" aria-label={`Delete ${row.type} record ${row.host}`} disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Delete the ${row.type} record for ${row.host}?`)) void run('dns-delete', { recordId: row.id }); }} className="p-1.5 text-text-secondary-v4 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                    {visibleRecords.length === 0 ? <tr><td colSpan={5} className="px-3 py-6 text-center text-text-muted-v4">No records found.</td></tr> : null}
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
            <button type="button" disabled={locked_out} onClick={() => void run('unlock', {}, 'Domain unlocked. You can now request the transfer code.')} className="v4-btn-secondary px-4 py-2 text-sm disabled:opacity-50">Unlock domain</button>
          ) : (
            <button type="button" disabled={locked_out} onClick={() => void run('email-auth-code')} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-50">{busy === 'email-auth-code' ? 'Sending' : 'Email transfer code'}</button>
          )}
        </div>
      ) : null}
    </div>
  );
}
