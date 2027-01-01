/**
 * Product desks for purchased services.
 * Domain, Zero Trust, and app-access already have their own surfaces.
 * Every other SKU maps to a usable desk instead of the VPS console.
 */

import { getPlan, type PlanCategory } from '@/lib/platform/plan-registry'
import { asText, isDomainServiceRecord, type ServiceRow } from '@/lib/portal/serviceDetail'

export type ServiceProductKind =
  | 'domain'
  | 'email'
  | 'compute'
  | 'hosting'
  | 'wordpress'
  | 'storage'
  | 'database'
  | 'dns'
  | 'kv'
  | 'workers'
  | 'pages'
  | 'queues'
  | 'tunnel'
  | 'containers'
  | 'cdn'
  | 'waf'
  | 'onion'
  | 'ai'
  | 'analytics'
  | 'retainer'
  | 'backup'
  | 'ssl'
  | 'ddos'
  | 'static_ip'
  | 'reseller'
  | 'marketplace'

export type ServiceProductDesk = {
  kind: ServiceProductKind
  label: string
  portalHref: string
  adminHref: string
  serviceHref: (serviceId: string) => string
  usesServerConsole: boolean
  usesHostLogin: boolean
  usesPower: boolean
  usesOs: boolean
  usesPanel: boolean
}

const COMPUTE_CATEGORIES = new Set<PlanCategory>(['vps', 'cloud_vps', 'dedicated', 'cloud_vpn'])
const HOSTING_CATEGORIES = new Set<PlanCategory>(['shared_hosting', 'website_builder'])

const CATEGORY_KIND: Partial<Record<PlanCategory, ServiceProductKind>> = {
  domains: 'domain',
  email_hosting: 'email',
  vps: 'compute',
  cloud_vps: 'compute',
  dedicated: 'compute',
  cloud_vpn: 'compute',
  shared_hosting: 'hosting',
  website_builder: 'hosting',
  wordpress: 'wordpress',
  object_storage: 'storage',
  managed_db: 'database',
  dns: 'dns',
  kv_store: 'kv',
  edge_compute: 'workers',
  pages: 'pages',
  queues: 'queues',
  tunnels: 'tunnel',
  containers: 'containers',
  cdn: 'cdn',
  waf: 'waf',
  privacy: 'onion',
  ai_services: 'ai',
  analytics: 'analytics',
  retainer: 'retainer',
  backup: 'backup',
  ssl: 'ssl',
  ddos: 'ddos',
  static_ip: 'static_ip',
  reseller: 'reseller',
  marketplace: 'marketplace',
}

const PREFIX_KIND: Array<[RegExp, ServiceProductKind]> = [
  [/^email-/, 'email'],
  [/^domain-/, 'domain'],
  [/^workers-/, 'workers'],
  [/^storage-/, 'storage'],
  [/^db-/, 'database'],
  [/^dns-/, 'dns'],
  [/^kv-/, 'kv'],
  [/^pages-/, 'pages'],
  [/^queue/, 'queues'],
  [/^tunnel-/, 'tunnel'],
  [/^container/, 'containers'],
  [/^cdn-/, 'cdn'],
  [/^waf-/, 'waf'],
  [/^onion-/, 'onion'],
  [/^ai-/, 'ai'],
  [/^analytics-/, 'analytics'],
  [/^shared-/, 'hosting'],
  [/^wp-/, 'wordpress'],
  [/^wordpress-/, 'wordpress'],
  [/^website-builder/, 'hosting'],
  [/^vps-/, 'compute'],
  [/^dedicated-/, 'compute'],
  [/^backup-/, 'backup'],
  [/^ssl-/, 'ssl'],
  [/^ddos-/, 'ddos'],
  [/^static-ip/, 'static_ip'],
  [/^dedicated-ip/, 'static_ip'],
  [/^retainer-/, 'retainer'],
  [/^reseller-/, 'reseller'],
]

const DESKS: Record<ServiceProductKind, Omit<ServiceProductDesk, 'kind' | 'serviceHref'>> = {
  domain: { label: 'Domain', portalHref: '/portal/domains', adminHref: '/admin/domains/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  email: { label: 'Email', portalHref: '/portal/email', adminHref: '/admin/services/', usesServerConsole: false, usesHostLogin: true, usesPower: false, usesOs: false, usesPanel: true },
  compute: { label: 'Server', portalHref: '/portal/service', adminHref: '/admin/services/', usesServerConsole: true, usesHostLogin: true, usesPower: true, usesOs: true, usesPanel: true },
  hosting: { label: 'Web hosting', portalHref: '/portal/service', adminHref: '/admin/services/', usesServerConsole: false, usesHostLogin: true, usesPower: false, usesOs: false, usesPanel: true },
  wordpress: { label: 'WordPress', portalHref: '/portal/service', adminHref: '/admin/services/', usesServerConsole: false, usesHostLogin: true, usesPower: false, usesOs: false, usesPanel: true },
  storage: { label: 'Object storage', portalHref: '/portal/cloud/storage', adminHref: '/admin/storage/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  database: { label: 'Managed database', portalHref: '/portal/cloud/database', adminHref: '/admin/databases/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  dns: { label: 'DNS', portalHref: '/portal/cloud/dns', adminHref: '/admin/dns/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  kv: { label: 'KV store', portalHref: '/portal/cloud/kv', adminHref: '/admin/kv/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  workers: { label: 'Workers', portalHref: '/portal/cloud/workers', adminHref: '/admin/workers/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  pages: { label: 'Pages', portalHref: '/portal/cloud/pages', adminHref: '/admin/pages/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  queues: { label: 'Queues', portalHref: '/portal/cloud/queues', adminHref: '/admin/queues/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  tunnel: { label: 'Tunnel', portalHref: '/portal/cloud/tunnels', adminHref: '/admin/tunnels/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  containers: { label: 'Containers', portalHref: '/portal/cloud/containers', adminHref: '/admin/containers/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  cdn: { label: 'CDN', portalHref: '/portal/cloud/cdn', adminHref: '/admin/cdn/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  waf: { label: 'WAF', portalHref: '/portal/cloud/waf', adminHref: '/admin/waf/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  onion: { label: 'Onion hosting', portalHref: '/portal/cloud/onion', adminHref: '/admin/onion/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  ai: { label: 'AI gateway', portalHref: '/portal/cloud/ai', adminHref: '/admin/ai-governance/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  analytics: { label: 'Analytics', portalHref: '/portal/analytics', adminHref: '/admin/analytics/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  retainer: { label: 'Retainer', portalHref: '/portal/retainers', adminHref: '/admin/retainers/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  backup: { label: 'Backup', portalHref: '/portal/support', adminHref: '/admin/tickets/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  ssl: { label: 'SSL', portalHref: '/portal/service', adminHref: '/admin/services/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  ddos: { label: 'DDoS', portalHref: '/portal/support', adminHref: '/admin/tickets/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  static_ip: { label: 'Static IP', portalHref: '/portal/service', adminHref: '/admin/services/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  reseller: { label: 'Reseller', portalHref: '/portal/reseller', adminHref: '/admin/partners/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
  marketplace: { label: 'Marketplace', portalHref: '/portal/marketplace', adminHref: '/admin/marketplace/', usesServerConsole: false, usesHostLogin: false, usesPower: false, usesOs: false, usesPanel: false },
}

function kindFromPlanId(planId: string): ServiceProductKind | null {
  const plan = getPlan(planId)
  if (plan?.category && CATEGORY_KIND[plan.category]) return CATEGORY_KIND[plan.category] || null
  const id = planId.toLowerCase()
  for (const [pattern, kind] of PREFIX_KIND) {
    if (pattern.test(id)) return kind
  }
  return null
}

export function serviceProductKind(service: {
  tier?: string | null
  planId?: string | null
  planName?: string | null
  plan_id?: string | null
  plan_name?: string | null
}): ServiceProductKind {
  const row: ServiceRow = {
    tier: service.tier,
    plan_id: service.planId || service.plan_id,
    plan_name: service.planName || service.plan_name,
  }
  if (isDomainServiceRecord(row)) return 'domain'
  const planId = asText(row.plan_id)
  const fromPlan = planId ? kindFromPlanId(planId) : null
  if (fromPlan) return fromPlan
  const planName = asText(row.plan_name).toLowerCase()
  const tier = asText(row.tier).toLowerCase()
  if (planId.toLowerCase().startsWith('email-') || tier === 'email' || /\bemail\b/.test(planName)) return 'email'
  if (COMPUTE_CATEGORIES.has(tier as PlanCategory) || /\bvps\b|\bdedicated\b/.test(planName)) return 'compute'
  if (HOSTING_CATEGORIES.has(tier as PlanCategory) || /\bwordpress\b/.test(planName)) {
    return /\bwordpress\b/.test(planName) ? 'wordpress' : 'hosting'
  }
  if (/\bstorage\b|\bbucket\b/.test(planName)) return 'storage'
  if (/\btunnel\b/.test(planName)) return 'tunnel'
  if (/\bworker/.test(planName)) return 'workers'
  if (/pages/.test(planName)) return 'pages'
  if (/\bdatabase\b|\bpostgres\b|\bmysql\b/.test(planName)) return 'database'
  if (/\bdns\b/.test(planName)) return 'dns'
  if (/queue/.test(planName)) return 'queues'
  if (/\bkv\b|key-value|vaultkv/.test(planName)) return 'kv'
  if (/container/.test(planName)) return 'containers'
  if (/\bcdn\b/.test(planName)) return 'cdn'
  if (/waf/.test(planName)) return 'waf'
  if (/\bai\b|vaultai/.test(planName)) return 'ai'
  if (/onion/.test(planName)) return 'onion'
  if (/\bssl\b/.test(planName)) return 'ssl'
  if (/analytics/.test(planName)) return 'analytics'
  if (/backup/.test(planName)) return 'backup'
  return 'compute'
}

export function serviceProductDesk(service: {
  id?: string | null
  tier?: string | null
  planId?: string | null
  planName?: string | null
  plan_id?: string | null
  plan_name?: string | null
}): ServiceProductDesk {
  const kind = serviceProductKind(service)
  const desk = DESKS[kind]
  const id = asText(service.id)
  return {
    kind,
    ...desk,
    serviceHref: (serviceId: string) => {
      if (kind === 'domain') return `/portal/service/${serviceId}`
      if (desk.portalHref !== '/portal/service') return desk.portalHref
      return `/portal/service/${serviceId}`
    },
    portalHref: id && desk.portalHref === '/portal/service' ? `/portal/service/${id}` : desk.portalHref,
  }
}

export function serviceProductDeskForKind(kind: ServiceProductKind, serviceId?: string | null): ServiceProductDesk {
  const desk = DESKS[kind]
  const id = asText(serviceId)
  return {
    kind,
    ...desk,
    serviceHref: (nextId: string) => {
      if (kind === 'domain') return `/portal/service/${nextId}`
      if (desk.portalHref !== '/portal/service') return desk.portalHref
      return `/portal/service/${nextId}`
    },
    portalHref: id && desk.portalHref === '/portal/service' ? `/portal/service/${id}` : desk.portalHref,
  }
}

export function isComputeProduct(kind: ServiceProductKind): boolean {
  return kind === 'compute'
}
