/**
 * Portal sidebar catalog — core always-on + app-gated items.
 * Enabled apps come from GET /api/portal/apps (platform_apps toggles).
 */

export type PortalNavItem = {
  href: string;
  label: string;
  /** When set, item is shown only if this app id is enabled (or always if unknown). */
  appId?: string;
  group: 'core' | 'cloud' | 'account';
};

export const PORTAL_NAV: readonly PortalNavItem[] = [
  { href: '/portal', label: 'Dashboard', group: 'core' },
  { href: '/portal/cloud', label: 'Cloud Overview', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/workers', label: 'Edge Workers', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/cdn', label: 'VaultCDN', group: 'cloud', appId: 'cdn' },
  { href: '/portal/cloud/waf', label: 'VaultWAF', group: 'cloud', appId: 'waf' },
  { href: '/portal/cloud/onion', label: 'Onion hosting', group: 'cloud', appId: 'onion' },
  { href: '/portal/cloud/storage', label: 'VaultR2 Storage', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/database', label: 'Managed DB', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/dns', label: 'Managed DNS', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/ai', label: 'VaultAI Gateway', group: 'cloud', appId: 'ai' },
  { href: '/portal/analytics', label: 'VaultAnalytics', group: 'cloud', appId: 'analytics' },
  { href: '/portal/cloud/tunnels', label: 'VaultTunnels', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/containers', label: 'Containers', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/queues', label: 'Queues', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/kv', label: 'VaultKV', group: 'cloud', appId: 'cloud' },
  { href: '/portal/cloud/pages', label: 'VaultPages', group: 'cloud', appId: 'cloud' },
  { href: '/portal/service', label: 'Hosting Slices', group: 'account' },
  { href: '/portal/deploy', label: 'Queue panel stack', group: 'account' },
  { href: '/portal/billing', label: 'Billing', group: 'account', appId: 'commerce' },
  { href: '/portal/retainers', label: 'Retainer hours', group: 'account', appId: 'commerce' },
  { href: '/portal/credit-notes', label: 'Credit notes', group: 'account', appId: 'commerce' },
  { href: '/portal/usage', label: 'Usage & cost', group: 'account', appId: 'usage' },
  { href: '/portal/invoice', label: 'Invoices', group: 'account', appId: 'commerce' },
  { href: '/portal/support', label: 'Support Tickets', group: 'account', appId: 'support' },
  { href: '/portal/lifecycle', label: 'Account journey', group: 'account' },
  { href: '/vaulthost/kb', label: 'Knowledge base', group: 'account' },
  { href: '/portal/marketplace', label: 'Modules', group: 'account', appId: 'marketplace' },
  { href: '/portal/downloads', label: 'Downloads', group: 'account' },
  { href: '/portal/referrals', label: 'Referrals', group: 'account', appId: 'referrals' },
  { href: '/portal/deal-room', label: 'Deal rooms', group: 'account', appId: 'deal_room' },
  { href: '/portal/partners', label: 'Partner programs', group: 'account', appId: 'partners' },
  { href: '/portal/partners/settings', label: 'Partner settings', group: 'account', appId: 'partners' },
  { href: '/portal/organization', label: 'Agency / Org', group: 'account', appId: 'org' },
  { href: '/reseller', label: 'Reseller office', group: 'account', appId: 'reseller' },
  { href: '/portal/reseller', label: 'Reseller console', group: 'account', appId: 'reseller' },
  { href: '/portal/manage', label: 'Manage apps', group: 'account' },
  { href: '/portal/sops', label: 'Operating guides', group: 'account' },
  { href: '/portal/company', label: 'Company seats', group: 'account' },
  { href: '/portal/data-room', label: 'Claims data room', group: 'account', appId: 'deal_room' },
  { href: '/portal/opensource', label: 'OSS stack', group: 'account', appId: 'opensource' },
  { href: '/portal/profile', label: 'Profile & Security', group: 'account' },
  { href: '/portal/access', label: 'Access', group: 'account' },
] as const;

/**
 * Filter nav by enabled app ids. Items without appId always show.
 * If enabledIds is null (load failed), show everything (fail open for UX).
 */
export function filterPortalNav(
  enabledIds: Set<string> | null,
  group?: PortalNavItem['group']
): PortalNavItem[] {
  return PORTAL_NAV.filter((item) => {
    if (group && item.group !== group) return false;
    if (!item.appId) return true;
    if (!enabledIds) return true;
    return enabledIds.has(item.appId);
  });
}
