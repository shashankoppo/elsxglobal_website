'use client';

import { useCallback, useEffect, useState } from 'react';
import { CONTACT } from '@/lib/contact';
import type { RegistrarCapabilities } from '@/lib/domains/registrarCapabilities';
import { capabilityOf, parseNameserverInput } from '@/lib/domains/lifecycleDesk';

type DnsRow = { id: string; type: string; host: string; value: string; ttl: number; distance: number };

const INPUT = 'w-full rounded-btn bg-ink border border-hairline px-3 py-2 text-sm text-text-primary-v4';
const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'CAA'];

function cap(capabilities: RegistrarCapabilities | null, action: keyof RegistrarCapabilities) {
  return capabilityOf(capabilities, action);
}

export function DomainRegistrarPanel({
  serviceId,
  domain,
  nameservers,
  locked,
  privacy,
  registered,
  connected,
  capabilities,
  privacySupported,
  dnsOnly = false,
  onDone,
}: {
  serviceId: string;
  domain: string;
  nameservers: string[];
  locked: boolean | null;
  privacy: boolean | null;
  registered: boolean;
  connected: boolean;
  capabilities: RegistrarCapabilities | null;
  privacySupported: boolean;
  dnsOnly?: boolean;
  onDone: () => void;
}) {
  const [ns, setNs] = useState(nameservers.join(', '));
  const [records, setRecords] = useState<DnsRow[] | null>(null);
  const [dnsError, setDnsError] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [draft, setDraft] = useState({ type: 'A', host: '@', value: '', ttl: 300, distance: 10 });
  const [editing, setEditing] = useState<string | null>(null);
  const [dnsLoading, setDnsLoading] = useState(false);
  const [nsError, setNsError] = useState('');
  const [confirmUnlock, setConfirmUnlock] = useState(false);

  const lockCap = cap(capabilities, 'lock');
  const privacyCap = cap(capabilities, 'privacy');
  const nsCap = cap(capabilities, 'nameservers');
  const dnsCap = cap(capabilities, 'dns');
  const codeCap = cap(capabilities, 'email-auth-code');
  const syncCap = cap(capabilities, 'sync');
  const mutationsOff = !connected || !registered;

  const post = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch('/api/portal/domains/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, serviceId, ...extra }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof json.error === 'string' ? json.error : 'That domain action did not complete.');
    return json as { message?: string; records?: DnsRow[] };
  }, [serviceId]);

  const loadDns = useCallback(async () => {
    if (!dnsCap.supported || !connected || !registered) {
      setRecords([]);
      return;
    }
    setDnsError('');
    setDnsLoading(true);
    try {
      const body = await post('dns-list');
      setRecords(Array.isArray(body.records) ? body.records : []);
    } catch (err) {
      setRecords(null);
      setDnsError(err instanceof Error ? err.message : 'DNS records could not be loaded.');
    } finally {
      setDnsLoading(false);
    }
  }, [connected, dnsCap.supported, post, registered]);

  useEffect(() => {
    setNs(nameservers.join(', '));
  }, [nameservers, serviceId]);

  useEffect(() => {
    setRecords(null);
    setMessage(null);
    void loadDns();
  }, [loadDns, serviceId]);

  const run = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    setMessage(null);
    try {
      const body = await post(action, extra);
      setMessage({ ok: true, text: body.message || 'Saved.' });
      if (action.startsWith('dns-')) await loadDns();
      onDone();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'That domain action did not complete.' });
    }
    setBusy('');
  };

  return (
    <div className="space-y-5">
      {message ? <p role="status" className={`text-sm ${message.ok ? 'text-emerald-500' : 'text-red-500'}`}>{message.text}</p> : null}
      {!connected ? (
        <p className="text-sm text-text-secondary-v4">
          Registrar credentials are missing. Local inventory stays visible. Mutating actions stay off until the provider is connected.
          Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
        </p>
      ) : null}

      {dnsOnly ? null : (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={Boolean(busy) || !connected || !syncCap.supported} onClick={() => void run('sync')} className="v4-btn-secondary px-3 py-2 text-sm disabled:opacity-40">
              {busy === 'sync' ? 'Syncing' : 'Sync registrar'}
            </button>
            <button
              type="button"
              disabled={Boolean(busy) || mutationsOff || !lockCap.supported}
              title={lockCap.supported ? undefined : lockCap.reason}
              onClick={() => (locked ? setConfirmUnlock(true) : void run('lock'))}
              className="v4-btn-secondary px-3 py-2 text-sm disabled:opacity-40"
            >
              {locked ? 'Unlock' : 'Lock'}
            </button>
            <button
              type="button"
              disabled={Boolean(busy) || mutationsOff || !privacyCap.supported || (!privacySupported && !privacy)}
              title={!privacyCap.supported ? privacyCap.reason : !privacySupported ? 'WHOIS privacy is not offered for this extension.' : undefined}
              onClick={() => void run(privacy ? 'privacy-off' : 'privacy-on')}
              className="v4-btn-secondary px-3 py-2 text-sm disabled:opacity-40"
            >
              {privacy ? 'Privacy off' : 'Privacy on'}
            </button>
            <button
              type="button"
              disabled={Boolean(busy) || mutationsOff || !codeCap.supported || (Boolean(locked) && codeCap.reason.includes('NameSilo'))}
              title={!codeCap.supported ? codeCap.reason : locked && codeCap.reason.includes('NameSilo') ? 'Unlock the domain before NameSilo emails the transfer code.' : undefined}
              onClick={() => void run('email-auth-code')}
              className="v4-btn-primary px-3 py-2 text-sm disabled:opacity-40"
            >
              {codeCap.reason.includes('shown once') ? 'Get transfer code' : 'Email transfer code'}
            </button>
          </div>
          {confirmUnlock ? (
            <div className="rounded-xl border border-signal/40 bg-signal/5 p-3 space-y-2">
              <p className="text-sm">Unlock {domain || 'this domain'}? Transfers away become possible until you lock it again.</p>
              <div className="flex gap-2">
                <button type="button" disabled={Boolean(busy)} onClick={() => { setConfirmUnlock(false); void run('unlock'); }} className="v4-btn-primary px-3 py-2 text-sm">Confirm unlock</button>
                <button type="button" onClick={() => setConfirmUnlock(false)} className="v4-btn-secondary px-3 py-2 text-sm">Cancel</button>
              </div>
            </div>
          ) : null}
          <ul className="space-y-1 text-xs text-text-muted-v4">
            {!lockCap.supported ? <li>Lock: {lockCap.reason}</li> : null}
            {!privacyCap.supported ? <li>Privacy: {privacyCap.reason}</li> : null}
            {!codeCap.supported ? <li>Transfer code: {codeCap.reason}</li> : <li>{codeCap.reason}</li>}
          </ul>

          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              const parsed = parseNameserverInput(ns);
              if (!parsed.ok) {
                setNsError(parsed.message);
                return;
              }
              setNsError('');
              void run('nameservers', { nameservers: parsed.hosts });
            }}
          >
            <label className="block text-sm">
              Nameservers
              <input className={`${INPUT} mt-1`} value={ns} onChange={(e) => setNs(e.target.value)} placeholder="ns1.example.net, ns2.example.net" />
            </label>
            {nsError ? <p className="text-xs text-red-500">{nsError}</p> : null}
            <button type="submit" disabled={Boolean(busy) || mutationsOff || !nsCap.supported} title={nsCap.supported ? undefined : nsCap.reason} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-40">
              {busy === 'nameservers' ? 'Saving' : 'Save nameservers'}
            </button>
            {!nsCap.supported ? <p className="text-xs text-text-muted-v4">{nsCap.reason}</p> : null}
          </form>
        </>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Registrar DNS records</h3>
        {!dnsCap.supported ? <p className="text-sm text-text-secondary-v4">{dnsCap.reason}</p> : null}
        {dnsError ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-hairline p-3 text-sm text-red-500">
            {dnsError}
            <button type="button" onClick={() => void loadDns()} className="text-signal">Retry</button>
          </div>
        ) : null}
        {dnsCap.supported && dnsLoading ? <p className="text-sm text-text-muted-v4">Loading registrar DNS records…</p> : null}
        {dnsCap.supported && records ? (
          <>
            <form
              className="grid gap-2 sm:grid-cols-6"
              onSubmit={(event) => {
                event.preventDefault();
                void run(editing ? 'dns-update' : 'dns-add', { recordId: editing || undefined, record: draft }).then(() => {
                  setEditing(null);
                  setDraft({ type: 'A', host: '@', value: '', ttl: 300, distance: 10 });
                });
              }}
            >
              <select aria-label="Record type" className={INPUT} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
                {DNS_TYPES.map((type) => <option key={type}>{type}</option>)}
              </select>
              <input aria-label="Host" className={INPUT} value={draft.host} onChange={(e) => setDraft({ ...draft, host: e.target.value })} />
              <input aria-label="Value" required className={`${INPUT} sm:col-span-2`} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} />
              <input aria-label="TTL" type="number" className={INPUT} value={draft.ttl} onChange={(e) => setDraft({ ...draft, ttl: Number(e.target.value) })} />
              <button type="submit" disabled={Boolean(busy) || mutationsOff} className="v4-btn-primary px-3 py-2 text-sm disabled:opacity-40">{editing ? 'Update' : 'Add'}</button>
            </form>
            <div className="overflow-x-auto rounded-xl border border-hairline">
              <table className="w-full text-sm">
                <thead className="bg-ink-surface text-xs text-text-muted-v4">
                  <tr>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-left">Host</th>
                    <th className="px-3 py-2 text-left">Value</th>
                    <th className="px-3 py-2 text-left">TTL</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {records.map((row) => (
                    <tr key={row.id} className="border-t border-hairline">
                      <td className="px-3 py-2">{row.type}</td>
                      <td className="px-3 py-2">{row.host || '@'}</td>
                      <td className="px-3 py-2 break-all">{row.type === 'MX' ? `${row.distance} ` : ''}{row.value}</td>
                      <td className="px-3 py-2">{row.ttl}</td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" className="text-signal mr-2" onClick={() => { setEditing(row.id); setDraft({ type: row.type, host: row.host || '@', value: row.value, ttl: row.ttl, distance: row.distance }); }}>Edit</button>
                        <button type="button" className="text-red-500" disabled={Boolean(busy) || mutationsOff} onClick={() => { if (window.confirm('Delete this DNS record?')) void run('dns-delete', { recordId: row.id }); }}>Delete</button>
                      </td>
                    </tr>
                  ))}
                  {records.length === 0 ? <tr><td colSpan={5} className="px-3 py-6 text-center text-text-muted-v4">No registrar DNS records on this domain.</td></tr> : null}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
        <p className="text-xs text-text-muted-v4">Domain {domain || 'not recorded'}. Public answers follow nameserver delegation.</p>
      </div>
    </div>
  );
}
