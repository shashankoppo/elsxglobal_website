'use client';

import { usePathname } from 'next/navigation';
import { ConsoleTabs } from '@/components/console/ConsoleKit';
import { ZONE_LEAVES } from '@/lib/portal/catalog-leaves';

const DOMAIN_LEAVES = [
  { href: '/portal/domains', label: 'List' },
  { href: '/portal/domains/domains', label: 'Domains' },
  { href: '/portal/domains/lock', label: 'Lock and privacy' },
  { href: '/portal/domains/nameservers', label: 'Nameservers' },
  { href: '/portal/domains/transfer', label: 'Transfer' },
  { href: '/portal/domains/events', label: 'Events' },
  { href: '/portal/domains/settings', label: 'Settings' },
  { href: '/portal/domains/zone/overview', label: 'Zone' },
];

export default function DomainsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const zoneView = pathname.includes('/portal/domains/zone');
  const items = zoneView
    ? ZONE_LEAVES.map((leaf) => ({
        href: leaf.id === 'overview' ? '/portal/domains/zone/overview' : leaf.href,
        label: leaf.label,
        active: leaf.id === 'overview'
          ? pathname.includes('/portal/domains/zone/overview')
          : pathname.startsWith(leaf.href),
      }))
    : DOMAIN_LEAVES.map((leaf) => ({
        ...leaf,
        active: leaf.href === '/portal/domains'
          ? pathname === '/portal/domains' || pathname === '/portal/domains/'
          : pathname.startsWith(leaf.href),
      }));
  return (
    <div>
      <div className="mb-4">
        <ConsoleTabs items={items} />
      </div>
      {children}
    </div>
  );
}
