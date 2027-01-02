/**
 * Portal sidebar catalog — a short, non-duplicated menu.
 * Dedicated desks stay in the sidebar. Inventory-only catalog desks stay
 * reachable from group hubs and search, not as a second copy of every link.
 */

import { leavesForService } from '@/lib/portal/catalog-leaves';
import { CATALOG_GROUPS, CATALOG_SERVICES, type CatalogGroupId } from '@/lib/portal/service-catalog';

export type PortalNavGroup = CatalogGroupId;

export type PortalNavItem = {
  href: string;
  label: string;
  appId?: string;
  group: PortalNavGroup;
  enterpriseOnly?: boolean;
};

export const PORTAL_NAV_GROUPS: ReadonlyArray<{ id: PortalNavGroup; label: string; href: string }> = CATALOG_GROUPS.map((group) => ({
  id: group.id,
  label: group.label,
  href: group.href,
}));

export type PortalNavSectionId = 'workspace' | 'build' | 'protect' | 'operate' | 'account';

/** Five sections so the rail stays short. Every catalog group stays reachable. */
export const PORTAL_NAV_SECTIONS: ReadonlyArray<{
  id: PortalNavSectionId;
  label: string;
  hint: string;
  groups: readonly PortalNavGroup[];
}> = [
  { id: 'workspace', label: 'Workspace', hint: 'Home, services, and recent work', groups: ['overview', 'recent'] },
  { id: 'build', label: 'Build', hint: 'Domains, compute, data, and AI', groups: ['domains', 'compute', 'ai', 'storage', 'database', 'images'] },
  { id: 'protect', label: 'Protect', hint: 'Access, network, security, and delivery', groups: ['zeroTrust', 'networking', 'security', 'abuse', 'threat', 'delivery'] },
  { id: 'operate', label: 'Operate', hint: 'Monitoring, integrations, and shared rules', groups: ['observability', 'monetization', 'reusability', 'integrations'] },
  { id: 'account', label: 'Account', hint: 'Billing, partners, and settings', groups: ['billing', 'work', 'settings', 'account', 'enterprise'] },
];

export function portalNavSectionForGroup(groupId: PortalNavGroup): PortalNavSectionId {
  return PORTAL_NAV_SECTIONS.find((section) => section.groups.includes(groupId))?.id || 'workspace';
}

export function portalNavSectionExpandedByDefault(sectionId: PortalNavSectionId, activeSection: PortalNavSectionId): boolean {
  return sectionId === activeSection;
}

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
  '/portal/cloud/git': 'pages',
  '/portal/cloud/automation': 'cloud',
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
  { href: '/portal/cloud', label: 'Compute overview', group: 'compute', appId: 'cloud' },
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

/** Everyday destinations. Nested partner, billing, and catalog desks stay on hubs and search. */
const SIDEBAR_NAV: PortalNavItem[] = [
  { href: '/portal', label: 'Home', group: 'overview' },
  { href: '/portal/service', label: 'My services', group: 'overview' },
  { href: '/portal/console', label: 'Console', group: 'overview' },
  { href: '/portal/recent', label: 'Recent', group: 'recent' },

  { href: '/portal/domains', label: 'Domains', group: 'domains' },
  { href: '/portal/cloud/dns', label: 'DNS', group: 'domains', appId: 'dns' },
  { href: '/portal/email', label: 'Email', group: 'domains' },

  { href: '/portal/hub/observability', label: 'Logs and metrics', group: 'observability' },
  { href: '/portal/analytics', label: 'Analytics', group: 'observability', appId: 'analytics' },
  { href: '/portal/usage', label: 'Usage', group: 'observability', appId: 'usage' },

  { href: '/portal/cloud', label: 'Compute overview', group: 'compute', appId: 'cloud' },
  { href: '/portal/cloud/workers', label: 'Workers', group: 'compute', appId: 'workers' },
  { href: '/portal/cloud/pages', label: 'Pages', group: 'compute', appId: 'pages' },
  { href: '/portal/cloud/git', label: 'Git', group: 'compute', appId: 'pages' },
  { href: '/portal/cloud/automation', label: 'Automation', group: 'compute', appId: 'cloud' },
  { href: '/portal/cloud/queues', label: 'Queues', group: 'compute', appId: 'queues' },
  { href: '/portal/cloud/containers', label: 'Containers', group: 'compute', appId: 'containers' },
  { href: '/portal/deploy', label: 'One-click apps', group: 'compute' },

  { href: '/portal/cloud/ai', label: 'AI', group: 'ai', appId: 'ai' },

  { href: '/portal/cloud/storage', label: 'Object storage', group: 'storage', appId: 'storage' },
  { href: '/portal/cloud/kv', label: 'Key-value store', group: 'storage', appId: 'kv' },

  { href: '/portal/cloud/database', label: 'Databases', group: 'database', appId: 'database' },

  { href: '/portal/zero-trust', label: 'Zero Trust', group: 'zeroTrust' },
  { href: '/portal/app-access', label: 'App access', group: 'zeroTrust' },
  { href: '/portal/desk/gateway', label: 'Gateway', group: 'zeroTrust' },
  { href: '/portal/cloud/tunnels', label: 'Tunnels', group: 'zeroTrust', appId: 'tunnel' },

  { href: '/portal/connectors', label: 'Connectors', group: 'networking' },

  { href: '/portal/cloud/waf', label: 'WAF', group: 'security', appId: 'waf' },
  { href: '/portal/desk/ssl', label: 'SSL/TLS', group: 'security' },
  { href: '/portal/cloud/onion', label: 'Onion hosting', group: 'security', appId: 'onion' },

  { href: '/portal/cloud/cdn', label: 'Cache', group: 'delivery', appId: 'cdn' },
  { href: '/portal/desk/cache-rules', label: 'Cache rules', group: 'delivery' },
  { href: '/portal/desk/speed', label: 'Speed', group: 'delivery' },

  { href: '/portal/marketplace', label: 'Apps', group: 'integrations', appId: 'marketplace' },

  { href: '/portal/billing', label: 'Billing', group: 'billing', appId: 'commerce' },
  { href: '/portal/invoice', label: 'Invoices', group: 'billing', appId: 'commerce' },
  { href: '/portal/licenses', label: 'Licenses', group: 'billing' },

  { href: '/portal/partners', label: 'Partners', group: 'work' },
  { href: '/portal/deal-room', label: 'Deal rooms', group: 'work', appId: 'deal_room' },
  { href: '/portal/reseller', label: 'Reseller', group: 'work', appId: 'reseller' },
  { href: '/portal/referrals', label: 'Referrals', group: 'work', appId: 'referrals' },
  { href: '/portal/vdr', label: 'VaultVDR', group: 'work', appId: 'vdr' },

  { href: '/portal/support', label: 'Support', group: 'account', appId: 'support' },
  { href: '/vaulthost/kb', label: 'Help articles', group: 'account' },

  { href: '/portal/profile', label: 'Profile', group: 'settings' },
  { href: '/portal/organization', label: 'Team', group: 'settings' },
  { href: '/portal/account/api-tokens', label: 'API tokens', group: 'settings' },
];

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

function catalogSearchNav(): PortalNavItem[] {
  return CATALOG_SERVICES.map((service) => ({
    href: service.href,
    label: service.label,
    group: service.group,
    appId: EXISTING_APP_IDS[service.href],
    enterpriseOnly: Boolean(service.enterpriseOnly),
  }));
}

function catalogLeafSearchNav(): PortalNavItem[] {
  const out: PortalNavItem[] = [];
  for (const service of CATALOG_SERVICES) {
    for (const leaf of leavesForService(service)) {
      if (leaf.id === 'overview') continue;
      out.push({
        href: leaf.href,
        label: `${service.label} · ${leaf.label}`,
        group: service.group,
        appId: EXISTING_APP_IDS[service.href],
        enterpriseOnly: Boolean(service.enterpriseOnly),
      });
    }
  }
  return out;
}

function enterpriseNav(): PortalNavItem[] {
  return CATALOG_SERVICES.filter((service) => service.group === 'enterprise').map((service) => ({
    href: service.href,
    label: service.label,
    group: service.group,
    enterpriseOnly: true,
  }));
}

export const PORTAL_NAV: readonly PortalNavItem[] = uniqueNav([
  ...SIDEBAR_NAV,
  ...enterpriseNav(),
]);

const PORTAL_SEARCH_NAV: readonly PortalNavItem[] = uniqueNav([
  ...catalogSearchNav(),
  ...catalogLeafSearchNav(),
  ...EXTRA_NAV,
  ...SIDEBAR_NAV,
  { href: '/portal/billing', label: 'Billing', group: 'billing', appId: 'commerce' },
]);

export function portalNavExpandedByDefault(groupId: PortalNavGroup, activeGroup: PortalNavGroup): boolean {
  return groupId === activeGroup;
}

export type PortalNavFilterOptions = {
  /** Default true: show sidebar items even without a matching paid app. False restores entitlement hiding. */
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
  const tokens = q.split(/\s+/).filter(Boolean);
  return filterNav(PORTAL_SEARCH_NAV, enabledIds, undefined, options)
    .filter((item) => {
      const hay = `${item.label} ${item.href}`.toLowerCase();
      return tokens.every((token) => hay.includes(token));
    })
    .slice(0, 14);
}

export function portalNavLabelForPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/portal';
  const match = [...PORTAL_SEARCH_NAV, ...PORTAL_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => item.href !== '/portal' && (path === item.href || path.startsWith(`${item.href}/`)));
  if (match) return match.label;
  if (path === '/portal' || path === '/portal/dashboard') return 'Home';
  return 'Portal';
}

export function portalNavGroupForPath(pathname: string): PortalNavGroup {
  const path = pathname.replace(/\/+$/, '') || '/portal';
  const match = [...PORTAL_SEARCH_NAV, ...PORTAL_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => item.href !== '/portal' && (path === item.href || path.startsWith(`${item.href}/`)));
  if (match) return match.group;
  if (path.startsWith('/portal/hub/')) {
    const id = path.slice('/portal/hub/'.length) as CatalogGroupId;
    if (CATALOG_GROUPS.some((group) => group.id === id)) return id;
  }
  if (path.startsWith('/portal/desk/')) {
    const id = path.slice('/portal/desk/'.length).split('/')[0];
    const service = CATALOG_SERVICES.find((row) => row.id === id);
    if (service) return service.group;
  }
  if (path.startsWith('/portal/enterprise')) return 'enterprise';
  if (path.startsWith('/portal/cloud') || path.startsWith('/portal/analytics')) return 'compute';
  if (path.startsWith('/portal/licenses')) return 'billing';
  if (path.startsWith('/portal/deal-room') || path.startsWith('/portal/data-room') || path.startsWith('/portal/vdr')) {
    return 'work';
  }
  if (path.startsWith('/portal/partners')) return 'work';
  if (path.startsWith('/portal/profile') || path.startsWith('/portal/organization') || path.startsWith('/portal/account')) {
    return 'settings';
  }
  return 'overview';
}
