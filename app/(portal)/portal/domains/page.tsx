'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DomainControls } from '@/components/domains/domain-controls';
import { TransferRequestForm } from '@/components/domains/transfer-request-form';

type DomainRow = {
  id: string;
  domain: string | null;
  plan_id: string | null;
  plan_name: string | null;
  status: string | null;
  issued_at: string | null;
  renewal_date: string | null;
  lifecycleLabel: string;
  registrar: {
    status?: string;
    expires?: string | null;
    locked?: boolean | null;
    nameservers?: string[];
    message?: string | null;
  } | null;
};

export default function PortalDomainsPage() {
  const [rows, setRows] = useState<DomainRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const selected = rows.find((row) => row.id === selectedId) || null;

  const load = useCallback(async () => {
    const res = await fetch('/api/portal/domains/', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof json.error === 'string' ? json.error : 'Could not load domains');
      return;
    }
    const list = Array.isArray(json.services) ? (json.services as DomainRow[]) : [];
    setRows(list);
    setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    setError('');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ProductConsole
      deskId="domains"
      metrics={[
        { label: 'Domains', value: rows.length },
        { label: 'Active', value: rows.filter((row) => row.lifecycleLabel.toLowerCase().includes('active')).length, tone: 'good' },
        { label: 'Expiring', value: rows.filter((row) => /expir/i.test(row.lifecycleLabel)).length, tone: 'warn' },
      ]}
    >
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <p className="text-xs text-text-muted-v4">
        Domain services stay on this account after payment. Lock, nameservers, and transfer-code email go to NameSilo when that registrar is live. Created time is the record clock. Issued time is the commercial start.
      </p>
      <div className="flex flex-wrap gap-3 text-xs">
        <Link href="/vaulthost/domains/" className="underline">Buy a catalog TLD</Link>
        <Link href="/vaulthost/domains/whois/" className="underline">Public RDAP lookup</Link>
        <Link href="/vaulthost/domains/transfer/" className="underline">Transfer notes</Link>
        <Link href="/portal/cloud/dns/" className="underline">DNS desk</Link>
      </div>
      {rows.length === 0 ? (
        <ConsoleEmpty
          title="No domain services on this account"
          hint="Checkout a catalog TLD. The service appears here after payment is claimed."
        />
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-hairline overflow-auto max-h-[480px]">
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setSelectedId(row.id)}
                className={`w-full text-left px-4 py-3 border-b border-hairline ${selectedId === row.id ? 'bg-muted/40' : ''}`}
              >
                <p className="text-sm font-medium">{row.domain || 'Domain not recorded'}</p>
                <p className="text-[12px] text-text-muted-v4">{row.lifecycleLabel} · {row.status || 'unknown'}</p>
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-hairline p-4 space-y-3">
            {selected ? (
              <>
                <h2 className="text-sm font-semibold">{selected.domain}</h2>
                <dl className="grid sm:grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-text-muted-v4 text-xs">Plan</dt><dd>{selected.plan_name || '—'}</dd></div>
                  <div><dt className="text-text-muted-v4 text-xs">Lifecycle</dt><dd>{selected.lifecycleLabel}</dd></div>
                  <div><dt className="text-text-muted-v4 text-xs">Issued</dt><dd>{selected.issued_at ? new Date(selected.issued_at).toLocaleString('en-IN') : 'Not recorded'}</dd></div>
                  <div><dt className="text-text-muted-v4 text-xs">Renews</dt><dd>{selected.renewal_date ? new Date(selected.renewal_date).toLocaleDateString('en-IN') : 'Not recorded'}</dd></div>
                  <div><dt className="text-text-muted-v4 text-xs">Registry expiry</dt><dd>{selected.registrar?.expires || 'Not recorded'}</dd></div>
                  <div><dt className="text-text-muted-v4 text-xs">Lock</dt><dd>{selected.registrar?.locked == null ? 'Not recorded' : selected.registrar.locked ? 'Locked' : 'Unlocked'}</dd></div>
                </dl>
                <p className="text-sm text-text-secondary-v4">{selected.registrar?.message || 'Registration stays pending until NameSilo or staff confirm the name.'}</p>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Link href={`/portal/service/${selected.id}`} className="underline">Open service record</Link>
                  {selected.plan_id ? (
                    <Link href={`/vaulthost/checkout/?plan=${encodeURIComponent(selected.plan_id)}&billing=annual&renewal=${encodeURIComponent(selected.id)}&domain=${encodeURIComponent(selected.domain || '')}`} className="underline">
                      Renew this name
                    </Link>
                  ) : null}
                </div>
                <DomainControls
                  serviceId={selected.id}
                  nameservers={selected.registrar?.nameservers || []}
                  locked={selected.registrar?.locked ?? null}
                  registered={selected.registrar?.status === 'registered'}
                  onDone={() => void load()}
                />
              </>
            ) : (
              <p className="text-sm text-text-muted-v4">Select a domain.</p>
            )}
          </div>
        </div>
      )}
      <TransferRequestForm />
    </ProductConsole>
  );
}
