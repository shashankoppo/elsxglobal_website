'use client';

import Link from 'next/link';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { CONTACT } from '@/lib/contact';
import { useCallback, useEffect, useState } from 'react';

const DESK_WORKFLOW_ID = 'dns';

type Zone = { id: string; domain: string; recordCount: number; status: string };

export function DomainZoneDnsLeaf() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [backend, setBackend] = useState<{ configured?: boolean; reachable?: boolean; probeFailed?: boolean; title?: string; detail?: string }>({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/cloud/dns', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    const data = json.data || json;
    if (!res.ok) {
      setError(typeof json.error === 'string' ? json.error : json.error?.message || 'DNS could not be loaded.');
      return;
    }
    setZones(Array.isArray(data.zones) ? data.zones : []);
    setBackend(data.backend || {});
    setError('');
  }, []);

  useEffect(() => { void load(); }, [load]);

  const connected = Boolean(backend.configured && backend.reachable !== false && !backend.probeFailed);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Zone DNS</h1>
      <ProviderStatusBanner
        connected={connected}
        provider="PowerDNS"
        detail={backend.detail || 'PowerDNS status is loading. Account DNS inventory stays visible.'}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Zones" value={zones.length} />
        <HonestMeter label="Records" value={zones.reduce((sum, zone) => sum + (zone.recordCount || 0), 0)} />
        <HonestMeter label="Adapter" value={backend.probeFailed ? 'Probe failed' : backend.configured ? 'Configured' : 'Not configured'} />
      </div>
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      <p className="text-sm text-text-secondary-v4">
        Zone and record CRUD lives on the DNS desk. Public resolution follows nameserver delegation.
        Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
      </p>
      <Link href="/portal/cloud/dns" className="v4-btn-primary inline-flex px-4 py-2 text-sm">Open DNS desk</Link>
    </div>
  );
}
