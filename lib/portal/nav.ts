/**
 * Portal sidebar catalog — Cloudflare-style account information architecture.
 * Catalog desks stay visible. Paid product desks still honor app entitlements
 * when an appId is set; catalog hubs and new desks have no appId so the full
 * service map remains on the portal.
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

function uniqueNav(items: PortalNavItem[]): PortalNavItem[] {
  const seen = new Set<string>();
  const out: PortalNavItem[] = [];
  for (const item of items) {
    const key = `${item.group}:${item.href}:${item.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export const PORTAL_NAV: readonly PortalNavItem[] = uniqueNav([
  ...CATALOG_GROUPS.filter((group) => group.id !== 'overview').map((group) => ({
    href: group.href,
    label: `${group.label} overview`,
    group: group.id,
    enterpriseOnly: group.id === 'enterprise',
  })),
  ...CATALOG_SERVICES.map((service) => ({
    href: service.href,
    label: service.label,
    group: service.group,
    appId: EXISTING_APP_IDS[service.href],
    enterpriseOnly: Boolean(service.enterpriseOnly),
  })),
  ...EXTRA_NAV,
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

export function filterPortalNav(
  enabledIds: Set<string> | null,
  group?: PortalNavItem['group'],
  options?: PortalNavFilterOptions
): PortalNavItem[] {
  const showFullCatalog = options?.showFullCatalog !== false;
  const enterprise = options?.enterprise === true;
  return PORTAL_NAV.filter((item) => {
    if (group && item.group !== group) return false;
    if (item.enterpriseOnly && !enterprise) return false;
    if (showFullCatalog) return true;
    if (!item.appId) return true;
    if (!enabledIds) return false;
    return enabledIds.has(item.appId);
  });
}

export function searchPortalNav(
  query: string,
  enabledIds: Set<string> | null,
  options?: PortalNavFilterOptions
): PortalNavItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return filterPortalNav(enabledIds, undefined, options)
    .filter((item) => `${item.label} ${item.href}`.toLowerCase().includes(q))
    .slice(0, 8);
}

export function portalNavGroupForPath(pathname: string): PortalNavGroup {
  const path = pathname.replace(/\/+$/, '') || '/portal';
  const match = [...PORTAL_NAV]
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
