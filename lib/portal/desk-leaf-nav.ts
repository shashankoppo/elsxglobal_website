import { CATALOG_SERVICES, type CatalogService } from '@/lib/portal/service-catalog';
import { leavesForService, type CatalogLeaf } from '@/lib/portal/catalog-leaves';

export function normalizeDeskPath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/portal';
}

export function matchesDeskPath(pathname: string, href: string): boolean {
  if (href === '/portal') {
    return pathname === '/portal' || pathname === '/portal/dashboard' || pathname.startsWith('/portal/dashboard/');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Desks that already render their own tab bar. Shared DeskLeafNav stays off so operators see one menu. */
const PAGE_OWNED_TAB_DESKS = new Set([
  'overview',
  'console',
  'services',
  'domain-list',
  'ai-gateway',
  'usage',
  'analytics',
  'alerts',
  'obs-overview',
  'profile',
  'members',
  'api-tokens',
  'access-settings',
  'oss-stack',
  'email-service',
  'zt-overview',
  'access',
  'ent-zt',
  'ent-rules',
  'ent-network',
  'ent-sla',
  'ent-audit',
  'ent-support',
  'ent-config',
]);

export function deskServiceForPath(pathname: string): CatalogService | null {
  const path = normalizeDeskPath(pathname);
  return (
    CATALOG_SERVICES.filter((item) => item.existingDesk)
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => matchesDeskPath(path, item.href)) || null
  );
}

export function deskUsesSharedLeafNav(service: CatalogService): boolean {
  return Boolean(service.existingDesk) && !PAGE_OWNED_TAB_DESKS.has(service.id);
}

export function activeDeskLeafId(pathname: string, leaves: CatalogLeaf[], queryTab: string | null): string {
  const path = normalizeDeskPath(pathname);
  const query = queryTab && leaves.some((leaf) => leaf.id === queryTab) ? queryTab : null;
  return (
    query ||
    leaves.find((leaf) => leaf.href === path)?.id ||
    leaves.find((leaf) => leaf.id !== 'overview' && path.endsWith(`/${leaf.id}`))?.id ||
    'overview'
  );
}

export function deskLeavesForPath(pathname: string): { service: CatalogService; leaves: CatalogLeaf[] } | null {
  const service = deskServiceForPath(pathname);
  if (!service || !deskUsesSharedLeafNav(service)) return null;
  return { service, leaves: leavesForService(service) };
}
