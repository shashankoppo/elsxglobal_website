/**
 * Canonical public indexable routes for sitemap + llms.txt.
 * Only paths that exist as App Router pages.
 */

export type SeoRoute = {
  path: string
  changeFrequency: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never'
  priority: number
}

export const CORE_ROUTES: SeoRoute[] = [
  { path: '/', changeFrequency: 'daily', priority: 1 },
  { path: '/about', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/contact', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/pricing', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/partners', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/careers', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/blog', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/case-studies', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/resources', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/compare', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/start', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/why-vaulthost', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/docs', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/services', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/sops', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/manuals', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/privacy', changeFrequency: 'monthly', priority: 0.3 },
  { path: '/terms', changeFrequency: 'monthly', priority: 0.3 },
]

export const DIVISION_ROUTES: SeoRoute[] = [
  { path: '/software', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/website-development', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/ai-solutions', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/cloud', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/cybersecurity', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/erp-crm', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/elsxtech', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/elsxbpo', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/elsxkpo', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/elsxconsultancy', changeFrequency: 'weekly', priority: 0.8 },
]

export const INDUSTRY_ROUTES: SeoRoute[] = [
  { path: '/industries', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/industries/fintech-banking', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/industries/healthcare-pharma', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/industries/manufacturing-iot', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/industries/e-commerce-retail', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/industries/logistics-supply-chain', changeFrequency: 'weekly', priority: 0.7 },
]

export const LOCATION_ROUTES: SeoRoute[] = [
  { path: '/locations', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/locations/jabalpur', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/locations/mumbai', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/locations/pune', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/locations/bangalore', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/locations/gurgaon', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/locations/dubai', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/locations/singapore', changeFrequency: 'weekly', priority: 0.65 },
]

export const VAULTHOST_ROUTES: SeoRoute[] = [
  { path: '/vaulthost', changeFrequency: 'daily', priority: 0.95 },
  { path: '/vaulthost/pricing', changeFrequency: 'daily', priority: 0.95 },
  { path: '/vaulthost/plans', changeFrequency: 'daily', priority: 0.92 },
  { path: '/vaulthost/shared', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/vaulthost/vps', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/vaulthost/cloud', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/vaulthost/dedicated', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/vaulthost/wordpress', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/vaulthost/dns', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/storage', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/tunnel', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/workers', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/ai-gateway', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/vaulthost/data-centers', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/status', changeFrequency: 'hourly', priority: 0.8 },
  { path: '/vaulthost/security', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/domains', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/domains/transfer', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/domains/whois', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/vaulthost/ssl', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/ssl/wildcard', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/vaulthost/ssl/comodo', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/vaulthost/email', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/email-routing', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/email/titan', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/vaulthost/email/workspace', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/vaulthost/kv', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/queues', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/serverless', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/inference', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/ddos', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/kb', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/compare', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/containers', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/database', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/managed-databases', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/managed-supabase', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/migration', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/pages', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/edge', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/services', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/vaulthost/deal-room', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/vaulthost/cdn', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/waf', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/onion', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/reseller', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/vaulthost/partner-api', changeFrequency: 'weekly', priority: 0.75 },
  { path: '/vaulthost/backup', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/retainers', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/addons', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/addons/object-storage', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/addons/cdn', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/addons/backups', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/vaulthost/addons/dedicated-ip', changeFrequency: 'weekly', priority: 0.6 },
  { path: '/vaulthost/monitoring', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/vaultanalytics', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/analytics', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/ci-cd', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/vaultgit', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/vaultautomation', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/vaultchat', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/stream', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/images', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/bot-management', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/load-balancer', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/zero-trust', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/vectorize', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/ai-pipelines', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/ai-ops', changeFrequency: 'weekly', priority: 0.65 },
  { path: '/vaulthost/website-builder', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/vaulthost/addons/website-builder', changeFrequency: 'weekly', priority: 0.6 },
]

export function allIndexableRoutes(): SeoRoute[] {
  const map = new Map<string, SeoRoute>()
  for (const r of [
    ...CORE_ROUTES,
    ...DIVISION_ROUTES,
    ...INDUSTRY_ROUTES,
    ...LOCATION_ROUTES,
    ...VAULTHOST_ROUTES,
  ]) {
    map.set(r.path, r)
  }
  return Array.from(map.values())
}
