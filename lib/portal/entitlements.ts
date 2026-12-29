/**
 * Customer portal entitlements.
 * Platform app toggles stay on the deployment. A signed-in customer only
 * receives modules that match a paid plan, an owned service, or a core
 * account desk. Unpaid cloud, reseller, and partner surfaces stay closed.
 */

import { APP_REGISTRY } from '@/lib/apps/registry'
import { getPlan, type PlanCategory } from '@/lib/platform/plan-registry'

export const ACCOUNT_APP_IDS = [
  'commerce',
  'support',
  'usage',
  'marketplace',
  'referrals',
  'licensing',
] as const

const CLOUD_CATEGORIES = new Set<PlanCategory>([
  'edge_compute',
  'object_storage',
  'ai_services',
  'analytics',
  'containers',
  'managed_db',
  'dns',
  'tunnels',
  'pages',
  'kv_store',
  'queues',
  'cdn',
  'waf',
  'privacy',
])

const CATEGORY_APP_IDS: Partial<Record<PlanCategory, string[]>> = {
  edge_compute: ['cloud', 'workers'],
  object_storage: ['cloud', 'storage'],
  ai_services: ['cloud', 'ai'],
  analytics: ['cloud', 'analytics'],
  containers: ['cloud', 'containers'],
  managed_db: ['cloud', 'database'],
  dns: ['cloud', 'dns'],
  tunnels: ['cloud', 'tunnel'],
  // Private tunnels ship with the same plans that include Zero Trust.
  vps: ['tunnel'],
  cloud_vps: ['tunnel'],
  dedicated: ['tunnel'],
  cloud_vpn: ['tunnel'],
  pages: ['cloud', 'pages'],
  kv_store: ['cloud', 'kv'],
  queues: ['cloud', 'queues'],
  cdn: ['cloud', 'cdn'],
  waf: ['cloud', 'waf', 'tunnel'],
  privacy: ['cloud', 'onion'],
  reseller: ['reseller'],
  marketplace: ['marketplace', 'vdr', 'deal_room', 'opensource'],
}

export const CLOUD_DESK_APP_IDS: Record<string, string> = {
  storage: 'storage',
  database: 'database',
  dns: 'dns',
  kv: 'kv',
  workers: 'workers',
  pages: 'pages',
  queues: 'queues',
  tunnels: 'tunnel',
  containers: 'containers',
  cdn: 'cdn',
  waf: 'waf',
  onion: 'onion',
  ai: 'ai',
}

export type EntitlementInput = {
  planIds?: Array<string | null | undefined>
  orgMember?: boolean
  reseller?: boolean
  partner?: boolean
}

export function categoriesFromPlanIds(planIds: Array<string | null | undefined>): Set<PlanCategory> {
  const categories = new Set<PlanCategory>()
  for (const planId of planIds) {
    const plan = getPlan(String(planId || ''))
    if (plan?.category) categories.add(plan.category)
  }
  return categories
}

export function entitledAppIds(input: EntitlementInput): Set<string> {
  const ids = new Set<string>(ACCOUNT_APP_IDS)
  const categories = categoriesFromPlanIds(input.planIds || [])
  for (const category of categories) {
    for (const appId of CATEGORY_APP_IDS[category] || []) ids.add(appId)
    if (CLOUD_CATEGORIES.has(category)) ids.add('cloud')
  }
  if (input.orgMember) ids.add('org')
  if (input.reseller || categories.has('reseller')) ids.add('reseller')
  if (input.partner) ids.add('partners')
  return ids
}

export function intersectEnabledApps(platformEnabled: Iterable<string>, entitled: Set<string>): Set<string> {
  const allowed = new Set<string>()
  for (const id of platformEnabled) {
    if (entitled.has(id)) allowed.add(id)
  }
  return allowed
}

export function appIdForPortalPath(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path.startsWith('/portal/cloud/database')) return 'database'
  if (path.startsWith('/portal/cloud/storage')) return 'storage'
  if (path.startsWith('/portal/cloud/dns')) return 'dns'
  if (path.startsWith('/portal/cloud/workers')) return 'workers'
  if (path.startsWith('/portal/cloud/tunnels')) return 'tunnel'
  if (path.startsWith('/portal/cloud/containers')) return 'containers'
  if (path.startsWith('/portal/cloud/pages')) return 'pages'
  if (path.startsWith('/portal/cloud/kv')) return 'kv'
  if (path.startsWith('/portal/cloud/queues')) return 'queues'
  if (path.startsWith('/portal/cloud/cdn')) return 'cdn'
  if (path.startsWith('/portal/cloud/waf')) return 'waf'
  if (path.startsWith('/portal/cloud/onion')) return 'onion'
  if (path.startsWith('/portal/cloud/ai')) return 'ai'
  if (path.startsWith('/portal/cloud')) return 'cloud'
  if (path.startsWith('/portal/analytics')) return 'analytics'
  if (path.startsWith('/portal/vdr')) return 'vdr'
  if (path.startsWith('/portal/deal-room') || path.startsWith('/portal/data-room')) return 'deal_room'
  if (path.startsWith('/portal/opensource')) return 'opensource'
  if (path.startsWith('/portal/reseller') || path === '/reseller' || path.startsWith('/reseller/')) return 'reseller'
  if (
    path.startsWith('/portal/partners/ops') ||
    path.startsWith('/portal/partners/infra') ||
    path.startsWith('/portal/partners/delivery') ||
    path.startsWith('/portal/partners/settings')
  ) {
    return 'partners'
  }
  return null
}

export function checkoutForApp(appId: string): string {
  const def = APP_REGISTRY.find((app) => app.id === appId)
  const category = def?.planCategories?.[0]
  return category ? `/vaulthost/pricing?category=${encodeURIComponent(category)}` : '/vaulthost/pricing'
}
