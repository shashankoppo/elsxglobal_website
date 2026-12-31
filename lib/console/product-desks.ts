/**
 * Dedicated product desks — one console identity per sellable module.
 * Public copy stays first-party. No competitor product names.
 */

export type ProductDeskId =
  | 'analytics'
  | 'deal_room'
  | 'vdr'
  | 'reseller_panel'
  | 'licenses'
  | 'dns'
  | 'storage'
  | 'workers'
  | 'domains';

export interface ProductDesk {
  id: ProductDeskId;
  name: string;
  kicker: string;
  summary: string;
  portalHref: string;
  adminHref: string;
  licenseProductId: string;
  tabs: Array<{ href: string; label: string }>;
}

export const PRODUCT_DESKS: readonly ProductDesk[] = [
  {
    id: 'analytics',
    name: 'VaultAnalytics',
    kicker: 'Product analytics',
    summary: 'First-party sites, write keys, and event counts. Empty totals mean no stored events.',
    portalHref: '/portal/analytics',
    adminHref: '/admin/analytics/',
    licenseProductId: 'analytics',
    tabs: [
      { href: '/portal/analytics', label: 'Sites' },
      { href: '/portal/licenses', label: 'License' },
      { href: '/vaulthost/kb/vaultanalytics-first-party', label: 'Guide' },
    ],
  },
  {
    id: 'deal_room',
    name: 'Deal rooms',
    kicker: 'Collaboration',
    summary: 'Private rooms for partner, quote, procurement, and investor work with NDA and invites.',
    portalHref: '/portal/deal-room',
    adminHref: '/admin/deal-rooms/',
    licenseProductId: 'deal_room',
    tabs: [
      { href: '/portal/deal-room', label: 'Rooms' },
      { href: '/portal/vdr', label: 'VaultVDR' },
      { href: '/portal/licenses', label: 'License' },
    ],
  },
  {
    id: 'vdr',
    name: 'VaultVDR',
    kicker: 'Data room',
    summary: 'First-party rooms, watermarked share links, and NDA gates. Optional adapters stay off until configured.',
    portalHref: '/portal/vdr',
    adminHref: '/admin/vdr/',
    licenseProductId: 'vdr',
    tabs: [
      { href: '/portal/vdr', label: 'Rooms' },
      { href: '/portal/deal-room', label: 'Deal rooms' },
      { href: '/portal/licenses', label: 'License' },
    ],
  },
  {
    id: 'reseller_panel',
    name: 'Reseller panel',
    kicker: 'Channel',
    summary: 'Licensed office for customers, catalog, storefront, keys, and settlement.',
    portalHref: '/portal/reseller',
    adminHref: '/admin/partners/',
    licenseProductId: 'reseller_panel',
    tabs: [
      { href: '/portal/reseller', label: 'Office' },
      { href: '/reseller', label: 'Dedicated office' },
      { href: '/portal/licenses', label: 'License' },
    ],
  },
  {
    id: 'licenses',
    name: 'Licenses',
    kicker: 'Entitlements',
    summary: 'Expiry, tier, seats, and feature flags for every licensed module on this account.',
    portalHref: '/portal/licenses',
    adminHref: '/admin/licenses/',
    licenseProductId: 'licenses',
    tabs: [
      { href: '/portal/licenses', label: 'My licenses' },
      { href: '/portal/marketplace', label: 'Modules' },
    ],
  },
  {
    id: 'domains',
    name: 'Domains',
    kicker: 'Domain manager',
    summary: 'Manage renewals, DNS records, nameservers, privacy, and transfers for your domains.',
    portalHref: '/portal/domains',
    adminHref: '/admin/domains/',
    licenseProductId: 'domains',
    tabs: [
      { href: '/portal/domains', label: 'My domains' },
      { href: '/portal/cloud/dns', label: 'VaultDNS zones' },
      { href: '/vaulthost/domains', label: 'Register a domain' },
    ],
  },
];

export function getProductDesk(id: string): ProductDesk | undefined {
  return PRODUCT_DESKS.find((desk) => desk.id === id);
}

export function searchAdminNavItems<
  T extends {
    title?: string;
    label?: string;
    items: Array<{ label: string; manages?: string; href?: string; link?: string }>;
  },
>(query: string, sections: T[]): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;
  const tokens = q.split(/\s+/).filter(Boolean);
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        const hay = `${item.label} ${item.manages || ''} ${item.href || ''} ${item.link || ''} ${section.title || ''} ${section.label || ''}`.toLowerCase();
        return tokens.every((token) => hay.includes(token));
      }),
    }))
    .filter((section) => section.items.length > 0);
}
