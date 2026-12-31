/**
 * Portal sidebar catalog — a short, non-duplicated menu.
 * Dedicated desks stay in the sidebar. Inventory-only catalog desks stay
 * reachable from group hubs and search, not as a second copy of every link.
 */

import { CATALOG_GROUPS, CATALOG_SERVICES, type CatalogGroupId } from '@/lib/portal/service-catalog';

export type PortalNavGroup = CatalogGroupId;

export type PortalNavItem = {
  href: string;
  label: string;
  appId?: string;
  group: PortalNavGroup;
  enterpriseOnly?: boolean;
};

export const PORTAL_NAV_GROUPS: ReadonlyArray<{ id: PortalNavGroup; label: string }> = CATALOG_GROUPS.map((group) => ({
  id: group.id,
  label: group.label,
}));

const EXISTING_APP_IDS: Record<string, string> = {
  '/portal/cloud/workers': 'workers',
  '/portal/cloud/cdn': 'cdn',
  '/portal/cloud/waf': 'waf',
  '/portal/cloud/onion': 'onion',
  '/portal/cloud/storage': 'storage',
  '/portal/cloud/database': 'database',
  '/portal/cloud/dns': 'dns',
  '/portal/cloud/ai': 'ai',
  '/portal/analytics': 'analytics',
  '/portal/cloud/tunnels': 'tunnel',
  '/portal/cloud/containers': 'containers',
  '/portal/cloud/queues': 'queues',
  '/portal/cloud/kv': 'kv',
  '/portal/cloud/pages': 'pages',
  '/portal/billing': 'commerce',
  '/portal/invoice': 'commerce',
  '/portal/quotes': 'commerce',
  '/portal/usage': 'usage',
  '/portal/credit-notes': 'commerce',
  '/portal/retainers': 'commerce',
  '/portal/support': 'support',
  '/portal/marketplace': 'marketplace',
  '/portal/opensource': 'opensource',
  '/portal/vdr': 'vdr',
  '/portal/deal-room': 'deal_room',
  '/portal/partners/ops': 'partners',
  '/portal/partners/infra': 'partners',
  '/portal/partners/delivery': 'partners',
  '/portal/partners/settings': 'partners',
  '/portal/reseller': 'reseller',
  '/reseller': 'reseller',
  '/portal/referrals': 'referrals',
};

const EXTRA_NAV: PortalNavItem[] = [
  { href: '/portal/cloud', label: 'Cloud overview', group: 'compute', appId: 'cloud' },
  { href: '/portal/cloud/onion', label: 'Onion hosting', group: 'security', appId: 'onion' },
  { href: '/portal/deploy', label: 'One-click apps', group: 'compute' },
  { href: '/portal/licenses', label: 'Licenses', group: 'billing' },
  { href: '/portal/invoice', label: 'Invoices', group: 'billing', appId: 'commerce' },
  { href: '/portal/quotes', label: 'Quotes', group: 'billing', appId: 'commerce' },
  { href: '/portal/credit-notes', label: 'Credit notes', group: 'billing', appId: 'commerce' },
  { href: '/portal/retainers', label: 'Retainer hours', group: 'billing', appId: 'commerce' },
  { href: '/portal/deal-room', label: 'Deal rooms', group: 'work', appId: 'deal_room' },
  { href: '/portal/partners', label: 'Partner programs', group: 'work' },
  { href: '/portal/partners/ops', label: 'Partner operations', group: 'work', appId: 'partners' },
  { href: '/portal/partners/infra', label: 'Infrastructure desk', group: 'work', appId: 'partners' },
  { href: '/portal/partners/delivery', label: 'Delivery desk', group: 'work', appId: 'partners' },
  { href: '/portal/partners/settings', label: 'Partner settings', group: 'work', appId: 'partners' },
  { href: '/portal/reseller', label: 'Reseller console', group: 'work', appId: 'reseller' },
  { href: '/reseller', label: 'Reseller office', group: 'work', appId: 'reseller' },
  { href: '/portal/referrals', label: 'Referrals', group: 'work', appId: 'referrals' },
  { href: '/portal/vdr', label: 'VaultVDR', group: 'work', appId: 'vdr' },
  { href: '/portal/support', label: 'Support', group: 'account', appId: 'support' },
  { href: '/portal/downloads', label: 'Downloads', group: 'account' },
  { href: '/portal/company', label: 'Company seats', group: 'account' },
  { href: '/portal/lifecycle', label: 'Account journey', group: 'account' },
  { href: '/portal/sops', label: 'Operating guides', group: 'account' },
  { href: '/vaulthost/kb', label: 'Knowledge base', group: 'account' },
  { href: '/portal/manage', label: 'Manage apps', group: 'account' },
  { href: '/portal/notifications', label: 'Notifications', group: 'account' },
];

const HUB_SKIP = new Set<CatalogGroupId>(['overview', 'recent', 'billing', 'account', 'work']);

function uniqueNav(items: PortalNavItem[]): PortalNavItem[] {
  const seen = new Set<string>();
  const out: PortalNavItem[] = [];
  for (const item of items) {
    const key = item.href.replace(/\/+$/, '') || item.href;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function dedicatedNav(): PortalNavItem[] {
  return CATALOG_SERVICES.filter((service) => service.existingDesk).map((service) => ({
    href: service.href,
    label: service.label,
    group: service.group,
    appId: EXISTING_APP_IDS[service.href],
    enterpriseOnly: Boolean(service.enterpriseOnly),
  }));
}

function hubNav(): PortalNavItem[] {
  return CATALOG_GROUPS.filter((group) => {
    if (HUB_SKIP.has(group.id)) return false;
    return CATALOG_SERVICES.some((service) => service.group === group.id && service.inventoryKind);
  }).map((group) => ({
    href: group.href,
    label: `${group.label} catalog`,
    group: group.id,
    enterpriseOnly: group.id === 'enterprise',
  }));
}

function catalogSearchNav(): PortalNavItem[] {
  return CATALOG_SERVICES.map((service) => ({
    href: service.href,
    label: service.label,
    group: service.group,
    appId: EXISTING_APP_IDS[service.href],
    enterpriseOnly: Boolean(service.enterpriseOnly),
  }));
}

export const PORTAL_NAV: readonly PortalNavItem[] = uniqueNav([
  ...dedicatedNav(),
  ...EXTRA_NAV,
  ...hubNav(),
  { href: '/portal/billing', label: 'Billing', group: 'billing', appId: 'commerce' },
]);

const PORTAL_SEARCH_NAV: readonly PortalNavItem[] = uniqueNav([
  ...catalogSearchNav(),
  ...EXTRA_NAV,
  ...hubNav(),
  { href: '/portal/billing', label: 'Billing', group: 'billing', appId: 'commerce' },
]);

export function portalNavExpandedByDefault(groupId: PortalNavGroup, activeGroup: PortalNavGroup): boolean {
  return groupId === 'overview' || groupId === activeGroup;
}

export type PortalNavFilterOptions = {
  /** Default true: show the full catalog. False restores entitlement hiding. */
  showFullCatalog?: boolean;
  /** Enterprise extras stay hidden until the account holds an enterprise-tier plan. */
  enterprise?: boolean;
};

function filterNav(
  items: readonly PortalNavItem[],
  enabledIds: Set<string> | null,
  group?: PortalNavItem['group'],
  options?: PortalNavFilterOptions,
): PortalNavItem[] {
  const showFullCatalog = options?.showFullCatalog !== false;
  const enterprise = options?.enterprise === true;
  return items.filter((item) => {
    if (group && item.group !== group) return false;
    if (item.enterpriseOnly && !enterprise) return false;
    if (showFullCatalog) return true;
    if (!item.appId) return true;
    if (!enabledIds) return false;
    return enabledIds.has(item.appId);
  });
}

export function filterPortalNav(
  enabledIds: Set<string> | null,
  group?: PortalNavItem['group'],
  options?: PortalNavFilterOptions
): PortalNavItem[] {
  return filterNav(PORTAL_NAV, enabledIds, group, options);
}

export function searchPortalNav(
  query: string,
  enabledIds: Set<string> | null,
  options?: PortalNavFilterOptions
): PortalNavItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return filterNav(PORTAL_SEARCH_NAV, enabledIds, undefined, options)
    .filter((item) => `${item.label} ${item.href}`.toLowerCase().includes(q))
    .slice(0, 8);
}

export function portalNavGroupForPath(pathname: string): PortalNavGroup {
  const path = pathname.replace(/\/+$/, '') || '/portal';
  const match = [...PORTAL_SEARCH_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => item.href !== '/portal' && (path === item.href || path.startsWith(`${item.href}/`)));
  if (match) return match.group;
  if (path.startsWith('/portal/hub/')) {
    const id = path.slice('/portal/hub/'.length) as CatalogGroupId;
    if (CATALOG_GROUPS.some((group) => group.id === id)) return id;
  }
  if (path.startsWith('/portal/desk/')) {
    const id = path.slice('/portal/desk/'.length);
    const service = CATALOG_SERVICES.find((row) => row.id === id);
    if (service) return service.group;
  }
  if (path.startsWith('/portal/enterprise')) return 'enterprise';
  if (path.startsWith('/portal/cloud') || path.startsWith('/portal/analytics')) return 'compute';
  if (path.startsWith('/portal/licenses')) return 'billing';
  if (path.startsWith('/portal/deal-room') || path.startsWith('/portal/data-room') || path.startsWith('/portal/vdr')) {
    return 'work';
  }
  return 'overview';
}
