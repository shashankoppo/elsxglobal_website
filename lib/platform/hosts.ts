/**
 * Public hostnames. Product DNS is elsxglobal.com (paths or subdomains).
 * Platform surfaces are managed from /admin/subdomains/ and should stay in sync
 * with Coolify / reverse-proxy routing.
 */
export const PLATFORM_APEX = 'elsxglobal.com';

export type PlatformSurfaceKind = 'path' | 'subdomain' | 'both';

export type PlatformSurface = {
  id: string;
  label: string;
  /** Leftmost DNS label when kind includes subdomain (e.g. api → api.elsxglobal.com) */
  subdomain: string | null;
  /** Path on www/apex when kind includes path */
  path: string | null;
  kind: PlatformSurfaceKind;
  purpose: string;
  /** Recommended DNS record type when publishing the subdomain */
  dnsType: 'A' | 'AAAA' | 'CNAME' | 'TXT';
};

/** Canonical product surfaces — source for admin Subdomains desk */
export const PLATFORM_SURFACES: PlatformSurface[] = [
  {
    id: 'www',
    label: 'Marketing site',
    subdomain: 'www',
    path: '/',
    kind: 'both',
    purpose: 'Public ELSxGlobal / VaultHost marketing and checkout',
    dnsType: 'CNAME',
  },
  {
    id: 'portal',
    label: 'Customer portal',
    subdomain: 'portal',
    path: '/portal',
    kind: 'both',
    purpose: 'Authenticated customer console',
    dnsType: 'CNAME',
  },
  {
    id: 'admin',
    label: 'Admin console',
    subdomain: 'admin',
    path: '/admin',
    kind: 'both',
    purpose: 'Staff control plane',
    dnsType: 'CNAME',
  },
  {
    id: 'api',
    label: 'Public API / gateway',
    subdomain: 'api',
    path: '/api',
    kind: 'both',
    purpose: 'PostgREST gateway, cloud APIs, webhooks',
    dnsType: 'CNAME',
  },
  {
    id: 'auth',
    label: 'Auth (GoTrue)',
    subdomain: 'auth',
    path: '/auth',
    kind: 'both',
    purpose: 'Supabase Auth endpoints proxied via gateway',
    dnsType: 'CNAME',
  },
  {
    id: 'status',
    label: 'Status page',
    subdomain: 'status',
    path: '/vaulthost/status',
    kind: 'both',
    purpose: 'Public platform status',
    dnsType: 'CNAME',
  },
  {
    id: 'docs',
    label: 'Docs / KB',
    subdomain: 'docs',
    path: '/docs',
    kind: 'both',
    purpose: 'Product documentation and SDK guides',
    dnsType: 'CNAME',
  },
  {
    id: 'reseller',
    label: 'Reseller console',
    subdomain: 'reseller',
    path: '/reseller',
    kind: 'both',
    purpose: 'Partner / reseller self-serve',
    dnsType: 'CNAME',
  },
  {
    id: 'tunnel',
    label: 'VaultTunnel ingress',
    subdomain: '*.tunnel',
    path: null,
    kind: 'subdomain',
    purpose: 'Customer tunnel hostnames (wildcard)',
    dnsType: 'CNAME',
  },
  {
    id: 'pages',
    label: 'VaultPages sites',
    subdomain: '*.pages',
    path: null,
    kind: 'subdomain',
    purpose: 'Per-project Pages hostnames (wildcard)',
    dnsType: 'CNAME',
  },
];

export function platformHost(label: string): string {
  const name = label.replace(/^\.+|\.+$/g, '');
  return name ? `${name}.${PLATFORM_APEX}` : PLATFORM_APEX;
}

export function surfaceHostname(surface: PlatformSurface): string | null {
  if (!surface.subdomain) return null;
  if (surface.subdomain.startsWith('*.')) {
    return `${surface.subdomain}.${PLATFORM_APEX}`;
  }
  return platformHost(surface.subdomain);
}
