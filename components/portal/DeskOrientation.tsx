'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CATALOG_GROUPS } from '@/lib/portal/service-catalog';
import { activeDeskLeafId, deskLeavesForPath, normalizeDeskPath } from '@/lib/portal/desk-leaf-nav';
import { portalNavGroupForPath, portalNavSectionForGroup, PORTAL_NAV_SECTIONS } from '@/lib/portal/nav';

export function DeskOrientation() {
  const pathname = normalizeDeskPath(usePathname() || '/portal');
  const groupId = portalNavGroupForPath(pathname);
  const group = CATALOG_GROUPS.find((item) => item.id === groupId);
  const section = PORTAL_NAV_SECTIONS.find((item) => item.id === portalNavSectionForGroup(groupId));
  const match = deskLeavesForPath(pathname);
  const activeLeaf = match ? activeDeskLeafId(pathname, match.leaves, null) : null;
  const currentIndex = match ? match.leaves.findIndex((leaf) => leaf.id === activeLeaf) : -1;
  const nextLeaf = match && currentIndex >= 0 ? match.leaves[currentIndex + 1] : undefined;
  const currentLeaf = match && currentIndex >= 0 ? match.leaves[currentIndex] : undefined;

  if (pathname === '/portal' || pathname === '/portal/dashboard') return null;

  return (
    <div className="portal-orient">
      <nav className="portal-crumbs" aria-label="Portal location">
        <Link href="/portal">Home</Link>
        {section ? (
          <>
            <span aria-hidden="true">/</span>
            <span>{section.label}</span>
          </>
        ) : null}
        {group && group.href !== '/portal' ? (
          <>
            <span aria-hidden="true">/</span>
            <Link href={group.href}>{group.label}</Link>
          </>
        ) : null}
        {match ? (
          <>
            <span aria-hidden="true">/</span>
            <Link href={match.service.href}>{match.service.label}</Link>
          </>
        ) : null}
        {currentLeaf && currentLeaf.id !== 'overview' ? (
          <>
            <span aria-hidden="true">/</span>
            <span>{currentLeaf.label}</span>
          </>
        ) : null}
      </nav>
      {match ? (
        <p className="portal-orient-next">
          {nextLeaf ? (
            <>
              Next on this desk:{' '}
              <Link href={nextLeaf.href}>{nextLeaf.label}</Link>
            </>
          ) : (
            <>This is the last page on {match.service.label}. Use the tabs to move back through the desk.</>
          )}
        </p>
      ) : null}
    </div>
  );
}
