/**
 * Customer portal entitlements.
 * Platform app toggles stay on the deployment. A signed-in customer only
 * receives modules that match a paid plan, an owned service, or a core
 * account desk. Unpaid cloud, reseller, and partner surfaces stay closed.
 */

import { APP_REGISTRY } from '@/lib/apps/registry'
import { getPlan, PLAN_REGISTRY, type PlanCategory } from '@/lib/platform/plan-registry'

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
  categories?: Iterable<PlanCategory>
  orgMember?: boolean
  reseller?: boolean
  partner?: boolean
}

export type OwnedPlanRecord = {
  plan_id?: string | null
  planId?: string | null
  plan_name?: string | null
  planName?: string | null
  plan_tier?: string | null
  tier?: string | null
  notes?: unknown
  specs_json?: unknown
}

const KIND_CATEGORY: Record<string, PlanCategory> = {
  tunnel: 'tunnels',
  workers: 'edge_compute',
  storage: 'object_storage',
  database: 'managed_db',
  dns: 'dns',
  kv: 'kv_store',
  pages: 'pages',
  queues: 'queues',
  containers: 'containers',
  cdn: 'cdn',
  waf: 'waf',
  onion: 'privacy',
  ai: 'ai_services',
  analytics: 'analytics',
  email: 'email_hosting',
  domain: 'domains',
  wordpress: 'wordpress',
  hosting: 'shared_hosting',
  compute: 'vps',
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value) return null
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
    } catch {
      return null
    }
  }
  return typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function planFromName(name: string) {
  const needle = name.trim().toLowerCase()
  if (!needle) return undefined
  return PLAN_REGISTRY.find((plan) => plan.name.toLowerCase() === needle)
}

export function resolveOwnedPlanId(row: OwnedPlanRecord): string | null {
  const direct = getPlan(String(row.plan_id || row.planId || ''))
  if (direct) return direct.id
  for (const blob of [row.notes, row.specs_json]) {
    const record = asRecord(blob)
    const nested = getPlan(String(record?.registry_plan_id || record?.plan_id || record?.planId || ''))
    if (nested) return nested.id
  }
  const named = planFromName(String(row.plan_name || row.planName || ''))
  return named?.id || null
}

export function planIdsFromOwnedRows(rows: OwnedPlanRecord[]): string[] {
  return rows.map(resolveOwnedPlanId).filter((id): id is string => Boolean(id))
}

export function categoriesFromOwnedRows(rows: OwnedPlanRecord[]): Set<PlanCategory> {
  const categories = categoriesFromPlanIds(planIdsFromOwnedRows(rows))
  for (const row of rows) {
    const specs = asRecord(row.specs_json)
    const kind = String(specs?.product_kind || '').toLowerCase()
    if (KIND_CATEGORY[kind]) categories.add(KIND_CATEGORY[kind])
    const planName = String(row.plan_name || row.planName || '').toLowerCase()
    if (/\btunnel\b/.test(planName)) categories.add('tunnels')
    if (/\bworker/.test(planName)) categories.add('edge_compute')
  }
  return categories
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
  for (const category of input.categories || []) categories.add(category)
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

/** Paid product desks stay open even if a platform toggle hid the unpaid catalog. */
export function openPaidDesks(platformEnabled: Iterable<string>, entitled: Set<string>): Set<string> {
  const platform = new Set(platformEnabled)
  const allowed = new Set<string>()
  const account = new Set<string>(ACCOUNT_APP_IDS)
  for (const id of entitled) {
    if (platform.has(id) || !account.has(id)) allowed.add(id)
  }
  return allowed
}

const DESK_PATH_APP_IDS: Record<string, string> = {
  database: 'database',
  storage: 'storage',
  dns: 'dns',
  workers: 'workers',
  tunnels: 'tunnel',
  tunnel: 'tunnel',
  containers: 'containers',
  pages: 'pages',
  kv: 'kv',
  queues: 'queues',
  cdn: 'cdn',
  waf: 'waf',
  onion: 'onion',
  ai: 'ai',
  gateway: 'tunnel',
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
  if (path.startsWith('/portal/cloud/git')) return 'pages'
  if (path.startsWith('/portal/cloud/automation')) return 'cloud'
  if (path.startsWith('/portal/cloud/kv')) return 'kv'
  if (path.startsWith('/portal/cloud/queues')) return 'queues'
  if (path.startsWith('/portal/cloud/cdn')) return 'cdn'
  if (path.startsWith('/portal/cloud/waf')) return 'waf'
  if (path.startsWith('/portal/cloud/onion')) return 'onion'
  if (path.startsWith('/portal/cloud/ai')) return 'ai'
  if (path.startsWith('/portal/cloud')) return 'cloud'
  if (path.startsWith('/portal/zero-trust') || path.startsWith('/portal/app-access')) return 'tunnel'
  if (path.startsWith('/portal/desk/')) {
    const deskId = path.slice('/portal/desk/'.length).split('/')[0] || ''
    return DESK_PATH_APP_IDS[deskId] || 'cloud'
  }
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
