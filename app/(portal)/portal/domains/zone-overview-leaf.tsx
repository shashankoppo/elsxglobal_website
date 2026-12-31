'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { CONTACT } from '@/lib/contact';
import type { RegistrarCapabilities } from '@/lib/domains/registrarCapabilities';
import {
  deskHonesty,
  formatRecordedDate,
  lockLabel,
  recordedExpiry,
  registrarProviderLabel,
} from '@/lib/domains/lifecycleDesk';
import { DomainLifecyclePanel, postDomainAction, type LifecycleDomain } from './lifecycle-panel';

type RegistrarDesk = {
  provider: string;
  connected: boolean;
  message: string;
  capabilities: RegistrarCapabilities;
};

export function DomainZoneOverviewLeaf() {
  const [rows, setRows] = useState<LifecycleDomain[]>([]);
  const [registrar, setRegistrar] = useState<RegistrarDesk | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const res = await fetch('/api/portal/domains/', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === 'string' ? json.error : 'Could not load zones');
        setLoading(false);
        return;
      }
      const next = Array.isArray(json.services) ? json.services as LifecycleDomain[] : [];
      setRows(next);
      setRegistrar(json.registrar && typeof json.registrar === 'object' ? json.registrar as RegistrarDesk : null);
      setSelectedId((prev) => prev || next[0]?.id || '');
      setError('');
    } catch {
      setError('Could not load zones');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('id');
    if (initial) setSelectedId(initial);
  }, []);

  const selected = useMemo(() => rows.find((row) => row.id === selectedId) || rows[0] || null, [rows, selectedId]);

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!selected) return { ok: false, message: 'Select a zone first.' };
    return postDomainAction(action, { serviceId: selected.id, ...extra });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-signal">Zone</p>
          <h1 className="text-2xl font-semibold">{selected?.domain || 'Domain zones'}</h1>
        </div>
        <Link href="/portal/domains" className="v4-btn-secondary px-3 py-2 text-sm">All domains</Link>
      </div>
      <ProviderStatusBanner
        connected={Boolean(registrar?.connected)}
        provider={registrarProviderLabel(registrar?.provider)}
        detail={registrar?.message || 'Registrar status is loading. Local inventory stays visible.'}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Zones" value={loading ? null : rows.length} />
        <HonestMeter label="Lock" value={selected ? lockLabel(selected.registrar?.locked) : null} />
        <HonestMeter label="Expires" value={selected ? formatRecordedDate(recordedExpiry(selected.registrar?.expires, selected.renewal_date)) : null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        {deskHonesty(registrar?.provider)} SSL handshake is on the SSL/TLS leaf. Help:{' '}
        <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
      </p>
      {error ? (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-hairline p-3 text-sm text-bad">
          {error}
          <button type="button" onClick={() => void load()} className="text-signal">Retry</button>
        </div>
      ) : null}
      {loading ? (
        <div className="space-y-2" aria-label="Loading zones">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-ink-surface-2 animate-pulse" />)}</div>
      ) : rows.length === 0 ? (
        error ? null : (
          <ConsoleEmpty
            title="No zones yet"
            hint="A zone appears after a domain is registered or transferred onto this account."
            action={<Link href="/vaulthost/domains/" className="v4-btn-primary px-4 py-2 text-sm">Find a domain</Link>}
          />
        )
      ) : (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <div className="overflow-hidden rounded-2xl border border-hairline">
            <p className="bg-ink-surface px-4 py-2 text-xs text-text-muted-v4">Zones on this account</p>
            <ul className="divide-y divide-hairline">
              {rows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={`w-full px-4 py-3 text-left text-sm ${selected?.id === row.id ? 'bg-signal/10 font-medium' : 'hover:bg-ink-surface'}`}
                  >
                    {row.domain || 'Domain not recorded'}
                    <span className="mt-1 block text-xs text-text-muted-v4">{row.lifecycleLabel || lockLabel(row.registrar?.locked)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {selected ? (
            <div className="rounded-2xl border border-hairline p-5 space-y-4">
              <div className="flex flex-wrap gap-2 text-sm">
                <Link href={`/portal/domains/zone/dns/?id=${encodeURIComponent(selected.id)}`} className="v4-btn-secondary px-3 py-1.5 text-xs">DNS records</Link>
                <Link href={`/portal/domains/settings/?id=${encodeURIComponent(selected.id)}`} className="v4-btn-secondary px-3 py-1.5 text-xs">Registrar settings</Link>
                <Link href={`/portal/domains/?id=${encodeURIComponent(selected.id)}`} className="v4-btn-secondary px-3 py-1.5 text-xs">Domain console</Link>
              </div>
              <DomainLifecyclePanel
                row={selected}
                connected={Boolean(registrar?.connected)}
                capabilities={registrar?.capabilities || null}
                connectedMessage={registrar?.message}
                provider={registrar?.provider}
                onAction={act}
                onDone={() => void load({ silent: true })}
              />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
