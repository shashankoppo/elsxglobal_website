'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsoleTabs } from '@/components/console/ConsoleKit';
import { activeDeskLeafId, deskLeavesForPath, normalizeDeskPath } from '@/lib/portal/desk-leaf-nav';

export function DeskLeafNav() {
  const pathname = normalizeDeskPath(usePathname() || '');
  const [tab, setTab] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setTab(new URLSearchParams(window.location.search).get('tab'));
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [pathname]);

  const match = deskLeavesForPath(pathname);
  if (!match) return null;
  const active = activeDeskLeafId(pathname, match.leaves, tab);
  return (
    <nav className="mb-4" aria-label={`${match.service.label} pages`}>
      <ConsoleTabs
        items={match.leaves.map((item) => ({
          href: item.href,
          label: item.label,
          active: item.id === active,
        }))}
      />
    </nav>
  );
}
