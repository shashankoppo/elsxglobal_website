/**
 * Unified operations console helpers.
 * Resources are assembled from owned rows. Secrets stay out of this catalog.
 */

import { customerFacingIp } from '@/lib/platform/publicSite'
import { serviceProductDesk, serviceProductKind } from '@/lib/portal/serviceProductDesk'

export type OpsResourceKind =
  | 'compute'
  | 'domain'
  | 'email'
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

export type OpsResource = {
  id: string
  kind: OpsResourceKind
  group: string
  name: string
  status: string
  href: string
  consoleHref?: string
  planName?: string
  hostname?: string
  ipAddress?: string
  relatedKey?: string
}

export type OpsNextAction = {
  id: string
  label: string
  href: string
  tone: 'warn' | 'signal' | 'default'
}

export type CloudInventorySource = {
  appId: string
  kind: OpsResourceKind
  group: string
  table: string
  ownerColumn: 'user_id' | 'tenant_id'
  select: string
  href: string
  nameKeys: string[]
  statusKeys: string[]
}

export const CLOUD_INVENTORY_SOURCES: readonly CloudInventorySource[] = [
  { appId: 'storage', kind: 'storage', group: 'Storage', table: 'cloud_storage_buckets', ownerColumn: 'tenant_id', select: 'id, name, status, tenant_id', href: '/portal/cloud/storage', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'database', kind: 'database', group: 'Database', table: 'cloud_databases', ownerColumn: 'user_id', select: 'id, name, status, user_id', href: '/portal/cloud/database', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'dns', kind: 'dns', group: 'Network', table: 'cloud_dns_zones', ownerColumn: 'tenant_id', select: 'id, domain, status, tenant_id', href: '/portal/cloud/dns', nameKeys: ['domain', 'name'], statusKeys: ['status'] },
  { appId: 'kv', kind: 'kv', group: 'Storage', table: 'cloud_kv_namespaces', ownerColumn: 'user_id', select: 'id, name, user_id', href: '/portal/cloud/kv', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'workers', kind: 'workers', group: 'Compute', table: 'cloud_workers', ownerColumn: 'tenant_id', select: 'id, name, status, tenant_id', href: '/portal/cloud/workers', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'pages', kind: 'pages', group: 'Compute', table: 'cloud_pages_projects', ownerColumn: 'user_id', select: 'id, name, status, user_id', href: '/portal/cloud/pages', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'queues', kind: 'queues', group: 'Compute', table: 'cloud_queues', ownerColumn: 'user_id', select: 'id, name, status, user_id', href: '/portal/cloud/queues', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'tunnel', kind: 'tunnel', group: 'Network', table: 'cloud_tunnels', ownerColumn: 'user_id', select: 'id, name, status, user_id', href: '/portal/cloud/tunnels', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'containers', kind: 'containers', group: 'Compute', table: 'cloud_containers', ownerColumn: 'user_id', select: 'id, name, status, user_id', href: '/portal/cloud/containers', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'cdn', kind: 'cdn', group: 'Network', table: 'edge_cdn_policies', ownerColumn: 'user_id', select: 'id, name, status, user_id, domain', href: '/portal/cloud/cdn', nameKeys: ['name', 'domain'], statusKeys: ['status'] },
  { appId: 'waf', kind: 'waf', group: 'Security', table: 'edge_waf_policies', ownerColumn: 'user_id', select: 'id, name, status, user_id', href: '/portal/cloud/waf', nameKeys: ['name'], statusKeys: ['status'] },
  { appId: 'onion', kind: 'onion', group: 'Privacy', table: 'onion_services', ownerColumn: 'user_id', select: 'id, name, status, user_id, hostname', href: '/portal/cloud/onion', nameKeys: ['name', 'hostname'], statusKeys: ['status'] },
  { appId: 'analytics', kind: 'analytics', group: 'Analytics', table: 'analytics_sites', ownerColumn: 'user_id', select: 'id, name, status, user_id, domain', href: '/portal/analytics', nameKeys: ['name', 'domain'], statusKeys: ['status'] },
]

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
}

function firstText(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = asText(row[key])
    if (value) return value
  }
  return ''
}

export function relatedKeyFor(hostname?: string | null, domain?: string | null): string {
  return asText(domain || hostname).toLowerCase()
}

export function resourceFromService(row: Record<string, unknown>): OpsResource | null {
  const id = asText(row.id)
  if (!id) return null
  const kind = serviceProductKind({
    tier: asText(row.tier),
    plan_id: asText(row.plan_id),
    plan_name: asText(row.plan_name),
  })
  const desk = serviceProductDesk({
    id,
    tier: asText(row.tier),
    plan_id: asText(row.plan_id),
    plan_name: asText(row.plan_name),
  })
  const hostname = asText(row.hostname)
  const domain = asText(row.domain)
  const name = hostname || domain || asText(row.plan_name) || id
  return {
    id,
    kind,
    group: kind === 'domain' ? 'Domains' : kind === 'email' ? 'Email' : kind === 'compute' ? 'Servers' : desk.label,
    name,
    status: asText(row.status) || 'unknown',
    href: desk.serviceHref(id),
    consoleHref: kind === 'compute' ? `/portal/service/${id}/console` : undefined,
    planName: asText(row.plan_name) || undefined,
    hostname: hostname || domain || undefined,
    ipAddress: customerFacingIp(asText(row.ip_address)) || undefined,
    relatedKey: relatedKeyFor(hostname, domain) || undefined,
  }
}

export function resourceFromCloudRow(
  source: CloudInventorySource,
  row: Record<string, unknown>,
): OpsResource | null {
  const id = asText(row.id)
  if (!id) return null
  const name = firstText(row, source.nameKeys) || id
  return {
    id: `${source.kind}:${id}`,
    kind: source.kind,
    group: source.group,
    name,
    status: firstText(row, source.statusKeys) || 'recorded',
    href: source.href,
    hostname: firstText(row, ['domain', 'hostname']) || undefined,
    relatedKey: relatedKeyFor(firstText(row, ['hostname']), firstText(row, ['domain', 'name'])) || undefined,
  }
}

export function searchOpsResources(resources: OpsResource[], query: string): OpsResource[] {
  const q = query.trim().toLowerCase()
  if (!q) return resources
  return resources.filter((row) =>
    [row.name, row.kind, row.group, row.status, row.planName, row.hostname, row.ipAddress, row.id]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q),
  )
}

export function relatedOpsResources(resources: OpsResource[], selected: OpsResource | null): OpsResource[] {
  if (!selected?.relatedKey) return []
  return resources.filter((row) => row.id !== selected.id && row.relatedKey === selected.relatedKey)
}

export function nextOpsActions(input: {
  resources: OpsResource[]
  unpaidInvoices: number
  openTickets: number
  pendingServices: number
}): OpsNextAction[] {
  const actions: OpsNextAction[] = []
  if (input.pendingServices > 0) {
    actions.push({
      id: 'pending',
      label: `${input.pendingServices} service${input.pendingServices === 1 ? '' : 's'} waiting for delivery`,
      href: '/portal/service',
      tone: 'warn',
    })
  }
  if (input.unpaidInvoices > 0) {
    actions.push({
      id: 'invoices',
      label: `${input.unpaidInvoices} invoice${input.unpaidInvoices === 1 ? '' : 's'} waiting for payment`,
      href: '/portal/invoice',
      tone: 'warn',
    })
  }
  if (input.openTickets > 0) {
    actions.push({
      id: 'tickets',
      label: `${input.openTickets} open support ticket${input.openTickets === 1 ? '' : 's'}`,
      href: '/portal/support',
      tone: 'signal',
    })
  }
  const compute = input.resources.find((row) => row.kind === 'compute')
  if (compute?.consoleHref) {
    actions.push({
      id: 'console',
      label: `Open console for ${compute.name}`,
      href: compute.consoleHref,
      tone: 'default',
    })
  }
  if (actions.length === 0) {
    actions.push({
      id: 'catalog',
      label: 'Order another product from the catalog',
      href: '/vaulthost/pricing',
      tone: 'default',
    })
  }
  return actions
}

export function opsConsoleLeaksSecret(payload: unknown): boolean {
  const blob = JSON.stringify(payload || {})
  return /"(console_)?password"\s*:|"console_username"\s*:|"ssh_public_key"\s*:|"manual_setup_notes"\s*:/.test(blob)
}

export type OpsHealth = {
  total: number
  active: number
  pending: number
  suspended: number
  other: number
}

export function opsHealth(resources: OpsResource[]): OpsHealth {
  const health: OpsHealth = { total: resources.length, active: 0, pending: 0, suspended: 0, other: 0 }
  for (const row of resources) {
    const status = row.status.toLowerCase()
    if (status === 'active' || status === 'running' || status === 'recorded' || status === 'used') health.active += 1
    else if (/pending|provisioning|awaiting/.test(status)) health.pending += 1
    else if (status === 'suspended' || status === 'stopped' || status === 'failed') health.suspended += 1
    else health.other += 1
  }
  return health
}

export type OpsTopologyNode = {
  key: string
  label: string
  resources: OpsResource[]
}

export function opsTopology(resources: OpsResource[]): OpsTopologyNode[] {
  const map = new Map<string, OpsResource[]>()
  for (const row of resources) {
    const key = row.relatedKey || `${row.kind}:${row.id}`
    const list = map.get(key) || []
    list.push(row)
    map.set(key, list)
  }
  return Array.from(map.entries())
    .map(([key, rows]) => ({
      key,
      label: rows.find((row) => row.hostname)?.hostname || rows[0]?.name || key,
      resources: rows,
    }))
    .sort((a, b) => b.resources.length - a.resources.length || a.label.localeCompare(b.label))
}

export function filterOpsResources(
  resources: OpsResource[],
  opts: { group?: string; status?: string; query?: string },
): OpsResource[] {
  const group = opts.group && opts.group !== 'All' ? opts.group : ''
  const status = opts.status && opts.status !== 'all' ? opts.status.toLowerCase() : ''
  const scoped = resources.filter((row) => {
    if (group && row.group !== group) return false
    if (!status) return true
    const value = row.status.toLowerCase()
    if (status === 'pending') return /pending|provisioning|awaiting/.test(value)
    if (status === 'active') return value === 'active' || value === 'running' || value === 'recorded' || value === 'used'
    if (status === 'attention') return value === 'suspended' || value === 'stopped' || value === 'failed'
    return value === status
  })
  return searchOpsResources(scoped, opts.query || '')
}

export function opsKindCounts(resources: OpsResource[]): Array<{ kind: string; label: string; count: number }> {
  const labels: Record<string, string> = {
    compute: 'Servers',
    domain: 'Domains',
    email: 'Mailboxes',
    storage: 'Storage',
    database: 'Databases',
    dns: 'DNS zones',
    kv: 'KV',
    workers: 'Workers',
    pages: 'Pages',
    queues: 'Queues',
    tunnel: 'Tunnels',
    containers: 'Containers',
    cdn: 'CDN',
    waf: 'WAF',
    onion: 'Onion',
    ai: 'API keys',
    analytics: 'Analytics sites',
  }
  const counts = new Map<string, number>()
  for (const row of resources) counts.set(row.kind, (counts.get(row.kind) || 0) + 1)
  return Array.from(counts.entries())
    .map(([kind, count]) => ({ kind, label: labels[kind] || kind, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export function manageActionsFor(resource: OpsResource): Array<{ label: string; href: string }> {
  const actions = [{ label: 'Open desk', href: resource.href }]
  if (resource.consoleHref) actions.push({ label: 'Browser console', href: resource.consoleHref })
  if (resource.kind === 'compute') {
    actions.push({ label: 'Install software', href: '/portal/deploy' })
    actions.push({ label: 'Usage', href: '/portal/usage' })
  }
  if (resource.kind === 'domain') actions.push({ label: 'Domain desk', href: '/portal/domains' })
  if (resource.kind === 'email') actions.push({ label: 'Mailbox desk', href: '/portal/email' })
  if (resource.kind !== 'compute' && resource.kind !== 'domain' && resource.kind !== 'email') {
    actions.push({ label: 'Product desk', href: resource.href })
  }
  actions.push({ label: 'Support', href: `/portal/support?service=${encodeURIComponent(resource.id.replace(/^[^:]+:/, ''))}` })
  actions.push({ label: 'Billing', href: '/portal/billing' })
  return actions
}
