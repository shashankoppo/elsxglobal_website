'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { CONTACT } from '@/lib/contact';
import { DomainRegistrarPanel } from './registrar-panel';
import type { RegistrarCapabilities } from '@/lib/domains/registrarCapabilities';

const DESK_WORKFLOW_ID = 'domain-list';

type DomainRow = {
  id: string;
  domain: string | null;
  lifecycleLabel?: string;
  registrar?: { locked?: boolean | null; privacy?: boolean | null; nameservers?: string[]; status?: string; expires?: string | null } | null;
  manageable?: boolean;
  privacy_supported?: boolean;
};

type RegistrarDesk = {
  provider: string;
  connected: boolean;
  message: string;
  capabilities: RegistrarCapabilities;
};

type Activity = { id: string; domain: string; operation: string; status: string; created_at?: string | null; response_detail?: string | null };

export function DomainLeavesDesk({ leaf }: { leaf: string }) {
  const [rows, setRows] = useState<DomainRow[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [registrar, setRegistrar] = useState<RegistrarDesk | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/portal/domains/', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof json.error === 'string' ? json.error : 'Could not load domains');
      setLoading(false);
      return;
    }
    const next = Array.isArray(json.services) ? json.services as DomainRow[] : [];
    setRows(next);
    setActivity(Array.isArray(json.activity) ? json.activity : []);
    setRegistrar(json.registrar || null);
    setSelectedId((prev) => prev || next[0]?.id || '');
    setError('');
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const selected = useMemo(() => rows.find((row) => row.id === selectedId) || rows[0] || null, [rows, selectedId]);
  const known = ['overview', 'records', 'events', 'settings'].includes(leaf);

  if (!known) {
    return <ConsoleEmpty title="Unknown domain page" hint="That domain leaf is not on this portal." />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-signal">Domain list</p>
          <h1 className="text-2xl font-semibold">{leaf === 'overview' ? 'Domains' : leaf}</h1>
        </div>
        <Link href="/portal/domains" className="v4-btn-secondary px-3 py-2 text-sm">Open domain console</Link>
      </div>
      <ProviderStatusBanner
        connected={Boolean(registrar?.connected)}
        provider={registrar?.provider === 'namecheap' ? 'Namecheap' : registrar?.provider === 'resellerclub' ? 'ResellerClub' : 'NameSilo'}
        detail={registrar?.message || 'Registrar status is loading. Local inventory stays visible.'}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Domains" value={loading ? null : rows.length} />
        <HonestMeter label="Activity" value={loading ? null : activity.length} />
        <HonestMeter label="Provider" value={registrar?.provider || null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        VaultHost is a reseller. Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
      </p>
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      {leaf === 'events' ? (
        activity.length === 0 ? <ConsoleEmpty title="No domain activity" hint="Empty stays empty until a registrar action is recorded." /> : (
          <ul className="divide-y divide-hairline rounded-2xl border border-hairline">
            {activity.map((item) => (
              <li key={item.id} className="px-4 py-3 text-sm">
                <p>{item.operation} · {item.domain} {item.status === 'failed' ? <span className="text-red-500">Failed</span> : null}</p>
                <p className="text-xs text-text-muted-v4">{item.created_at || ''} {item.response_detail || ''}</p>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {leaf === 'overview' || leaf === 'records' ? (
        rows.length === 0 && !loading ? <ConsoleEmpty title="No domains yet" hint="Register a domain or transfer one you already own." /> : (
          <div className="overflow-x-auto rounded-2xl border border-hairline">
            <table className="w-full text-sm">
              <thead className="bg-ink-surface text-xs text-text-muted-v4">
                <tr>
                  <th className="px-4 py-3 text-left">Domain</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Lock</th>
                  <th className="px-4 py-3 text-left">Privacy</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="px-4 py-3">
                      <button type="button" className="text-left font-medium hover:text-signal" onClick={() => setSelectedId(row.id)}>{row.domain || 'Domain not recorded'}</button>
                    </td>
                    <td className="px-4 py-3">{row.lifecycleLabel || '—'}</td>
                    <td className="px-4 py-3">{row.registrar?.locked == null ? '—' : row.registrar.locked ? 'Locked' : 'Unlocked'}</td>
                    <td className="px-4 py-3">{row.registrar?.privacy == null ? '—' : row.registrar.privacy ? 'On' : 'Off'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
      {leaf === 'settings' ? (
        selected && selected.manageable !== false ? (
          <div className="rounded-2xl border border-hairline p-5">
            <label className="mb-4 block text-sm">
              Domain
              <select className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm" value={selected.id} onChange={(e) => setSelectedId(e.target.value)}>
                {rows.map((row) => <option key={row.id} value={row.id}>{row.domain || row.id}</option>)}
              </select>
            </label>
            <DomainRegistrarPanel
              serviceId={selected.id}
              domain={(selected.domain || '').toLowerCase()}
              nameservers={selected.registrar?.nameservers || []}
              locked={selected.registrar?.locked ?? null}
              privacy={selected.registrar?.privacy ?? null}
              registered={selected.registrar?.status === 'registered'}
              connected={Boolean(registrar?.connected)}
              capabilities={registrar?.capabilities || null}
              privacySupported={selected.privacy_supported !== false}
              onDone={() => void load()}
            />
          </div>
        ) : <ConsoleEmpty title="No domain selected" hint="Register a domain before changing lock, privacy, nameservers, or DNS." />
      ) : null}
    </div>
  );
}
