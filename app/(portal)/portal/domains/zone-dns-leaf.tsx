'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

export function DomainZoneDnsLeaf() {
  const params = useSearchParams();
  const id = String(params.get('id') || '').trim();
  const dnsHref = id ? `/portal/domains/?id=${encodeURIComponent(id)}` : '/portal/domains/';
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-signal">Zone DNS</p>
        <h1 className="text-2xl font-semibold">Domain DNS</h1>
      </div>
      <p className="text-sm text-text-secondary-v4">
        Public answers follow the nameservers on this domain. While the registrar default nameservers are in use, edit records on the domain console DNS tab.
        VaultDNS zones on this deployment are a separate store and only answer after the domain is delegated to them.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={dnsHref} className="v4-btn-primary px-4 py-2 text-sm">Open domain DNS</Link>
        <Link href="/portal/cloud/dns" className="v4-btn-secondary px-4 py-2 text-sm">Open VaultDNS zones</Link>
      </div>
    </div>
  );
}
