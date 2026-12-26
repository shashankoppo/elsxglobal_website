/**
 * Reseller office information architecture — signed-in desks only.
 */

import type { ResellerConsoleTab } from './types';

export type ResellerNavGroupId = 'operate' | 'commerce' | 'channel' | 'platform';

export interface ResellerNavItem {
  tab: ResellerConsoleTab;
  label: string;
}

export interface ResellerNavGroup {
  id: ResellerNavGroupId;
  label: string;
  items: ResellerNavItem[];
}

export const RESELLER_CONSOLE_NAV: readonly ResellerNavGroup[] = [
  {
    id: 'operate',
    label: 'Operate',
    items: [
      { tab: 'overview', label: 'Overview' },
      { tab: 'customers', label: 'Customers' },
      { tab: 'orders', label: 'Orders' },
      { tab: 'services', label: 'Services' },
    ],
  },
  {
    id: 'commerce',
    label: 'Commerce',
    items: [
      { tab: 'catalog', label: 'Catalog' },
      { tab: 'storefront', label: 'Storefront' },
      { tab: 'website', label: 'Website' },
      { tab: 'ledger', label: 'Ledger' },
    ],
  },
  {
    id: 'channel',
    label: 'Channel',
    items: [
      { tab: 'brand', label: 'Brand kit' },
      { tab: 'keys', label: 'API keys' },
      { tab: 'webhooks', label: 'Webhooks' },
    ],
  },
  {
    id: 'platform',
    label: 'Platform',
    items: [
      { tab: 'modules', label: 'Modules' },
      { tab: 'downloads', label: 'Downloads' },
      { tab: 'sync', label: 'Sync' },
      { tab: 'audit', label: 'Audit' },
      { tab: 'docs', label: 'Docs' },
    ],
  },
] as const;

export const RESELLER_CONSOLE_TABS: readonly ResellerNavItem[] = RESELLER_CONSOLE_NAV.flatMap(
  (group) => group.items
);

export function isResellerConsoleTab(value: string): value is ResellerConsoleTab {
  return RESELLER_CONSOLE_TABS.some((item) => item.tab === value);
}

export function resellerOfficeHref(tab: ResellerConsoleTab): string {
  return tab === 'overview' ? '/reseller/' : `/reseller/?tab=${tab}`;
}
