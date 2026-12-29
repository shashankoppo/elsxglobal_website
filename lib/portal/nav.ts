/**
 * Portal sidebar catalog — core always-on + app-gated items.
 * Enabled apps come from GET /api/portal/apps (platform toggles ∩ paid entitlements).
 */

export type PortalNavGroup = 'home' | 'hosting' | 'cloud' | 'billing' | 'work' | 'account';

export type PortalNavItem = {
  href: string;
  label: string;
  /** When set, item is shown only if this app id is enabled (or always if unknown). */
  appId?: string;
  group: PortalNavGroup;
};

export const PORTAL_NAV_GROUPS: ReadonlyArray<{ id: PortalNavGroup; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'hosting', label: 'Hosting' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'billing', label: 'Billing' },
  { id: 'work', label: 'Partners & deals' },
  { id: 'account', label: 'Account' },
];

export const PORTAL_NAV: readonly PortalNavItem[] = [
  { href: '/portal', label: 'Dashboard', group: 'home' },
  { href: '/portal/console', label: 'Operations console', group: 'home' },
  { href: '/portal/service', label: 'My services', group: 'hosting' },
  { href: '/portal/domains', label: 'Domains', group: 'hosting' },
  { href: '/portal/email', label: 'Email mailboxes', group: 'hosting' },
  { href: '/portal/deploy', label: 'One-click apps', group: 'hosting' },
  { href: '/portal/cloud/tunnels', label: 'Tunnels', group: 'hosting', appId: 'tunnel' },
  { href: '/portal/zero-trust', label: 'Zero Trust', group: 'hosting' },
  { href: '/portal/app-access', label: 'Application access', group: 'hosting' },
  { href: '/portal/cloud', label: 'Cloud overview', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/workers', label: 'Edge Workers', group: 'cloud', appId: 'workers' },
  { href: '/portal/cloud/cdn', label: 'VaultCDN', group: 'cloud', appId: 'cdn' },
  { href: '/portal/cloud/waf', label: 'VaultWAF', group: 'cloud', appId: 'waf' },
  { href: '/portal/cloud/onion', label: 'Onion hosting', group: 'cloud', appId: 'onion' },
  { href: '/portal/cloud/storage', label: 'Object Storage', group: 'cloud', appId: 'storage' },
  { href: '/portal/cloud/database', label: 'Managed DB', group: 'cloud', appId: 'database' },
  { href: '/portal/cloud/dns', label: 'Managed DNS', group: 'cloud', appId: 'dns' },
  { href: '/portal/cloud/ai', label: 'VaultAI Gateway', group: 'cloud', appId: 'ai' },
  { href: '/portal/analytics', label: 'VaultAnalytics', group: 'cloud', appId: 'analytics' },
  { href: '/portal/vdr', label: 'VaultVDR', group: 'work', appId: 'vdr' },
  { href: '/portal/licenses', label: 'Licenses', group: 'billing' },
  { href: '/portal/cloud/containers', label: 'Containers', group: 'cloud', appId: 'containers' },
  { href: '/portal/cloud/queues', label: 'Queues', group: 'cloud', appId: 'queues' },
  { href: '/portal/cloud/kv', label: 'VaultKV', group: 'cloud', appId: 'kv' },
  { href: '/portal/cloud/pages', label: 'VaultPages', group: 'cloud', appId: 'pages' },
  { href: '/portal/billing', label: 'Billing', group: 'billing', appId: 'commerce' },
  { href: '/portal/invoice', label: 'Invoices', group: 'billing', appId: 'commerce' },
  { href: '/portal/quotes', label: 'Quotes', group: 'billing', appId: 'commerce' },
  { href: '/portal/usage', label: 'Usage & cost', group: 'billing', appId: 'usage' },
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
  { href: '/portal/organization', label: 'Organization', group: 'work' },
  { href: '/portal/support', label: 'Support', group: 'account', appId: 'support' },
  { href: '/portal/marketplace', label: 'Modules', group: 'account', appId: 'marketplace' },
  { href: '/portal/downloads', label: 'Downloads', group: 'account' },
  { href: '/portal/opensource', label: 'Integrations', group: 'account', appId: 'opensource' },
  { href: '/portal/company', label: 'Company seats', group: 'account' },
  { href: '/portal/lifecycle', label: 'Account journey', group: 'account' },
  { href: '/portal/sops', label: 'Operating guides', group: 'account' },
  { href: '/vaulthost/kb', label: 'Knowledge base', group: 'account' },
  { href: '/portal/manage', label: 'Manage apps', group: 'account' },
  { href: '/portal/notifications', label: 'Notifications', group: 'account' },
  { href: '/portal/profile', label: 'Profile & security', group: 'account' },
  { href: '/portal/access', label: 'Access', group: 'account' },
] as const;

/**
 * Filter nav by enabled app ids. Items without appId always show.
 * If enabledIds is null (still loading or load failed), hide gated items.
 */
export function portalNavExpandedByDefault(groupId: PortalNavGroup, activeGroup: PortalNavGroup): boolean {
  return groupId === 'home' || groupId === activeGroup;
}

export function filterPortalNav(
  enabledIds: Set<string> | null,
  group?: PortalNavItem['group']
): PortalNavItem[] {
  return PORTAL_NAV.filter((item) => {
    if (group && item.group !== group) return false;
    if (!item.appId) return true;
    if (!enabledIds) return false;
    return enabledIds.has(item.appId);
  });
}

export function searchPortalNav(query: string, enabledIds: Set<string> | null): PortalNavItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return filterPortalNav(enabledIds)
    .filter((item) => `${item.label} ${item.href}`.toLowerCase().includes(q))
    .slice(0, 8);
}

export function portalNavGroupForPath(pathname: string): PortalNavGroup {
  const match = PORTAL_NAV.find((item) => item.href !== '/portal' && (pathname === item.href || pathname.startsWith(`${item.href}/`) || pathname.startsWith(item.href)));
  if (match) return match.group;
  if (pathname.startsWith('/portal/cloud') || pathname.startsWith('/portal/analytics')) return 'cloud';
  if (pathname.startsWith('/portal/licenses')) return 'billing';
  if (
    pathname.startsWith('/portal/deal-room') ||
    pathname.startsWith('/portal/data-room') ||
    pathname.startsWith('/portal/vdr')
  ) {
    return 'work';
  }
  return 'home';
}
