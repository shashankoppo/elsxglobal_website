import Link from 'next/link';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { ZONE_LEAVES } from '@/lib/portal/catalog-leaves';
import { CONTACT } from '@/lib/contact';
import { DomainZoneDnsLeaf } from '../../zone-dns-leaf';

const OWNING_DESK: Record<string, { href: string; label: string }> = {
  ssl: { href: '/portal/desk/ssl', label: 'SSL/TLS desk' },
  security: { href: '/portal/cloud/waf', label: 'WAF desk' },
  waf: { href: '/portal/cloud/waf', label: 'WAF desk' },
  speed: { href: '/portal/desk/speed', label: 'Speed desk' },
  caching: { href: '/portal/cloud/cdn', label: 'CDN desk' },
  rules: { href: '/portal/desk/cache-rules', label: 'Cache rules desk' },
  network: { href: '/portal/cloud/tunnels', label: 'Tunnels desk' },
  traffic: { href: '/portal/desk/load-balancing', label: 'Load balancing desk' },
  analytics: { href: '/portal/analytics', label: 'Analytics desk' },
};

export default function DomainZoneLeafPage({ params }: { params: { leaf: string } }) {
  const leaf = ZONE_LEAVES.find((item) => item.id === params.leaf);
  if (!leaf || leaf.id === 'overview') {
    return <ConsoleEmpty title="Unknown zone page" hint="That zone leaf is not on this portal." />;
  }
  if (leaf.id === 'dns') {
    return <DomainZoneDnsLeaf />;
  }
  const owner = OWNING_DESK[leaf.id];
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="domain-list" leaf={leaf.id} />
      <div className="space-y-3 rounded-2xl border border-hairline p-5">
        <h1 className="text-xl font-semibold">Zone {leaf.label}</h1>
        <p className="text-sm text-text-secondary-v4">
          This zone tab does not invent {leaf.label} state. Open the owning desk to change it. Domain registrar controls stay on /portal/domains.
        </p>
        {owner ? <Link href={owner.href} className="text-signal text-sm">{owner.label}</Link> : null}
        <p className="text-xs text-text-muted-v4">
          Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
        </p>
      </div>
    </div>
  );
}
