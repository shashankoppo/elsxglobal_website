'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsoleTabs } from '@/components/console/ConsoleKit';
import { CATALOG_SERVICES } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/portal';
}

function matchesDesk(pathname: string, href: string): boolean {
  if (href === '/portal') {
    return pathname === '/portal' || pathname === '/portal/dashboard' || pathname.startsWith('/portal/dashboard/');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DeskLeafNav() {
  const pathname = normalizePath(usePathname() || '');
  const [tab, setTab] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setTab(new URLSearchParams(window.location.search).get('tab'));
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [pathname]);

  const service = CATALOG_SERVICES.filter((item) => item.existingDesk)
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => matchesDesk(pathname, item.href));
  if (!service) return null;
  const leaves = leavesForService(service);
  const queryTab = tab && leaves.some((leaf) => leaf.id === tab) ? tab : null;
  const active =
    queryTab ||
    leaves.find((leaf) => leaf.href === pathname)?.id ||
    leaves.find((leaf) => leaf.id !== 'overview' && pathname.endsWith(`/${leaf.id}`))?.id ||
    'overview';
  return (
    <div className="mb-4">
      <ConsoleTabs
        items={leaves.map((item) => ({
          href: item.href,
          label: item.label,
          active: item.id === active,
        }))}
      />
    </div>
  );
}
