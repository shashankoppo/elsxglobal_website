'use client';

import { usePathname } from 'next/navigation';
import { ConsoleTabs } from '@/components/console/ConsoleKit';
import { ZONE_LEAVES } from '@/lib/portal/catalog-leaves';

export default function DomainsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const zoneView = pathname.includes('/portal/domains/zone');
  return (
    <div>
      {zoneView ? (
        <div className="mb-4">
          <ConsoleTabs items={ZONE_LEAVES.map((leaf) => ({ href: leaf.href, label: leaf.label }))} />
        </div>
      ) : null}
      {children}
    </div>
  );
}
