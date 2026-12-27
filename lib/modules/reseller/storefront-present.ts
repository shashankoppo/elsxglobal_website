/**
 * Customer-facing presentation for reseller storefronts.
 * Prices and plan ids stay on the registry. This layer only labels and groups.
 */

export const STOREFRONT_EXCLUDED_CATEGORIES = new Set(['reseller', 'marketplace']);

export const STOREFRONT_FAMILY_ORDER = [
  'shared_hosting',
  'wordpress',
  'vps',
  'cloud_vps',
  'dedicated',
  'email_hosting',
  'website_builder',
  'backup',
  'domains',
  'ssl',
  'static_ip',
  'dns',
  'object_storage',
  'managed_db',
  'containers',
  'edge_compute',
  'pages',
  'kv_store',
  'queues',
  'tunnels',
  'cdn',
  'waf',
  'ai_services',
  'analytics',
  'cloud_vpn',
  'retainer',
  'privacy',
  'ddos',
] as const;

const FAMILY_LABELS: Record<string, string> = {
  shared_hosting: 'Shared hosting',
  wordpress: 'WordPress',
  vps: 'VPS',
  cloud_vps: 'Cloud compute',
  dedicated: 'Dedicated servers',
  email_hosting: 'Email',
  website_builder: 'Website builder',
  backup: 'Backups',
  domains: 'Domains',
  ssl: 'Certificates',
  static_ip: 'Static IP',
  dns: 'DNS',
  object_storage: 'Object storage',
  managed_db: 'Managed databases',
  containers: 'Containers',
  edge_compute: 'Workers',
  pages: 'Pages',
  kv_store: 'KV',
  queues: 'Queues',
  tunnels: 'Tunnels',
  cdn: 'CDN',
  waf: 'WAF',
  ai_services: 'AI',
  analytics: 'Analytics',
  cloud_vpn: 'VPN',
  retainer: 'Support retainers',
  privacy: 'Privacy',
  ddos: 'DDoS',
};

export function isStorefrontCustomerCategory(category: string): boolean {
  return !STOREFRONT_EXCLUDED_CATEGORIES.has(category);
}

export function storefrontFamilyLabel(category: string): string {
  return FAMILY_LABELS[category] || category.replace(/_/g, ' ');
}

export function storefrontFamilyRank(category: string): number {
  const idx = (STOREFRONT_FAMILY_ORDER as readonly string[]).indexOf(category);
  return idx === -1 ? STOREFRONT_FAMILY_ORDER.length : idx;
}

export function presentStorefrontFeature(feature: string): string {
  const trimmed = String(feature || '').trim();
  if (!trimmed) return '';
  if (/catalog label/i.test(trimmed)) {
    return `${trimmed.replace(/\s*catalog label\s*/gi, '').trim()} · catalog figure`;
  }
  return trimmed;
}

export function presentStorefrontSummary(text: string): string {
  return String(text || '')
    .replace(/\bSKU\b/g, 'plan')
    .replace(/INR\+GST checkout/gi, 'INR checkout')
    .replace(/Staff deliver credentials after INR checkout\./gi, 'Credentials are delivered after checkout.')
    .replace(/Staff fulfillment until a node is assigned\./gi, 'Staff fulfill the order after payment.')
    .replace(/Staff deliver credentials until a node adapter is assigned\./gi, 'Staff deliver credentials after payment.')
    .trim();
}

export function presentStorefrontMaturity(maturity: string): string | null {
  const value = String(maturity || 'ga').toLowerCase();
  if (value === 'ga') return null;
  if (value === 'beta') return 'Beta — confirm scope at checkout';
  if (value === 'alpha') return 'Preview — confirm scope at checkout';
  return null;
}

export function checkoutHrefWithCycle(href: string, cycle: 'monthly' | 'annual'): string {
  const url = href.includes('?') ? href : `${href}?`;
  const join = href.includes('?') ? '&' : '?';
  if (/[?&]billing=/.test(href)) return href;
  return `${url}${join}billing=${cycle}`;
}

export function accentInk(hex: string): string {
  const raw = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(raw)) return '#041018';
  const r = Number.parseInt(raw.slice(0, 2), 16);
  const g = Number.parseInt(raw.slice(2, 4), 16);
  const b = Number.parseInt(raw.slice(4, 6), 16);
  const y = (r * 299 + g * 587 + b * 114) / 1000;
  return y > 160 ? '#041018' : '#ffffff';
}
