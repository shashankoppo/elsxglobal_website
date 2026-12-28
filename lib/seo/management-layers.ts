/**
 * Public map from a service landing to the real workflow and management desks.
 * Admin URLs are named because staff already use them. They still require staff sign-in.
 */

import { getPlan } from '@/lib/platform/plan-registry'
import { familyPathForPlan, publicPathForPlan } from '@/lib/seo/product-landings'

export type ManagementLayer = {
  id: 'discover' | 'buy' | 'fulfill' | 'customer' | 'staff' | 'support'
  label: string
  href: string
  detail: string
  signedIn?: boolean
}

export type ServiceWorkflow = {
  path: string
  familyPath: string
  buyHref: string
  buyLabel: string
  customerHref: string
  staffHref: string
  supportHref: string
  backend: string[]
  layers: ManagementLayer[]
}

const DEFAULT_WORKFLOW: Omit<ServiceWorkflow, 'path' | 'layers'> = {
  familyPath: '/vaulthost/services',
  buyHref: '/vaulthost/pricing/',
  buyLabel: 'See catalog pricing',
  customerHref: '/portal/service/',
  staffHref: '/admin/services/',
  supportHref: '/portal/support/',
  backend: [
    'Checkout creates a pending order. Coupons and wallet credits commit only after the order is claimed.',
    'Default fulfillment is staff-managed until a node adapter is assigned.',
    'The portal shows credentials and live controls only after they are recorded.',
  ],
}

const PATH_WORKFLOWS: Record<string, Partial<Omit<ServiceWorkflow, 'path' | 'layers'>>> = {
  '/vaulthost': { familyPath: '/vaulthost', buyHref: '/vaulthost/pricing/', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/vps': { familyPath: '/vaulthost/vps', buyHref: '/vaulthost/checkout/?plan=vps-standard&billing=monthly', buyLabel: 'Checkout VPS', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/shared': { familyPath: '/vaulthost/shared', buyHref: '/vaulthost/checkout/?plan=shared-business&billing=monthly', buyLabel: 'Checkout shared hosting', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/dedicated': { familyPath: '/vaulthost/dedicated', buyHref: '/vaulthost/checkout/?plan=dedicated-metal&billing=monthly', buyLabel: 'Checkout Dedicated Metal', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/wordpress': { familyPath: '/vaulthost/wordpress', buyHref: '/vaulthost/checkout/?plan=wordpress-managed&billing=monthly', buyLabel: 'Checkout WordPress', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/email': { familyPath: '/vaulthost/email', buyHref: '/vaulthost/checkout/?plan=email-starter&billing=monthly', buyLabel: 'Checkout email', customerHref: '/portal/email/', staffHref: '/admin/emails/' },
  '/vaulthost/email-routing': { familyPath: '/vaulthost/email', buyHref: '/vaulthost/email/', buyLabel: 'Open email SKUs', customerHref: '/portal/email/', staffHref: '/admin/emails/' },
  '/vaulthost/email/titan': { familyPath: '/vaulthost/email', buyHref: '/vaulthost/email/', buyLabel: 'Open email SKUs', customerHref: '/portal/email/', staffHref: '/admin/emails/' },
  '/vaulthost/email/workspace': { familyPath: '/vaulthost/email', buyHref: '/vaulthost/email/', buyLabel: 'Open email SKUs', customerHref: '/portal/email/', staffHref: '/admin/emails/' },
  '/start': { familyPath: '/software', buyHref: '/start/', buyLabel: 'Send a project brief', customerHref: '/portal/support/', staffHref: '/admin/leads/', backend: ['A project brief is stored as a lead. A submit is not a signed contract.', 'Staff can send a sales quote after the brief.', 'Hosting or email, if needed, still check out from plan-registry SKUs.'] },
  '/why-vaulthost': { familyPath: '/vaulthost', buyHref: '/start/', buyLabel: 'Send a project brief', customerHref: '/portal/support/', staffHref: '/admin/leads/', backend: ['This page compares operating models. It does not publish a competitor price table.', 'Catalog SKUs still check out from the plan registry.', 'A project brief stores a lead for staff follow-up.'] },
  '/vaulthost/website-builder': { familyPath: '/vaulthost/website-builder', buyHref: '/vaulthost/checkout/?plan=website-builder-starter&billing=monthly', buyLabel: 'Checkout website builder', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/domains': { familyPath: '/vaulthost/domains', buyHref: '/vaulthost/domains/', buyLabel: 'Search a catalog TLD', customerHref: '/portal/domains/', staffHref: '/admin/domains/', backend: ['Domain checkout is a 1–10 year term product.', 'Fulfillment registers the name at NameSilo when purchasing is enabled, otherwise staff complete it.', 'Lock, nameservers, transfer-code email, and renewal sit on /portal/domains after delivery.'] },
  '/vaulthost/domains/transfer': { familyPath: '/vaulthost/domains', buyHref: '/vaulthost/domains/transfer/', buyLabel: 'Open the transfer form', customerHref: '/portal/domains/', staffHref: '/admin/domains/' },
  '/vaulthost/domains/whois': { familyPath: '/vaulthost/domains', buyHref: '/vaulthost/domains/', buyLabel: 'Open domain catalog', customerHref: '/portal/domains/', staffHref: '/admin/domains/' },
  '/vaulthost/dns': { familyPath: '/vaulthost/dns', buyHref: '/vaulthost/checkout/?plan=dns-starter&billing=monthly', buyLabel: 'Checkout DNS', customerHref: '/portal/cloud/dns/', staffHref: '/admin/dns/' },
  '/vaulthost/storage': { familyPath: '/vaulthost/storage', buyHref: '/vaulthost/checkout/?plan=storage-starter&billing=monthly', buyLabel: 'Checkout storage', customerHref: '/portal/cloud/storage/', staffHref: '/admin/storage/' },
  '/vaulthost/kv': { familyPath: '/vaulthost/kv', buyHref: '/vaulthost/checkout/?plan=kv-starter&billing=monthly', buyLabel: 'Checkout KV', customerHref: '/portal/cloud/kv/', staffHref: '/admin/kv/' },
  '/vaulthost/queues': { familyPath: '/vaulthost/queues', buyHref: '/vaulthost/checkout/?plan=queues-starter&billing=monthly', buyLabel: 'Checkout queues', customerHref: '/portal/cloud/queues/', staffHref: '/admin/queues/' },
  '/vaulthost/workers': { familyPath: '/vaulthost/workers', buyHref: '/vaulthost/checkout/?plan=workers-starter&billing=monthly', buyLabel: 'Checkout workers', customerHref: '/portal/cloud/workers/', staffHref: '/admin/workers/' },
  '/vaulthost/pages': { familyPath: '/vaulthost/pages', buyHref: '/vaulthost/checkout/?plan=pages-starter&billing=monthly', buyLabel: 'Checkout Pages', customerHref: '/portal/cloud/pages/', staffHref: '/admin/pages/' },
  '/vaulthost/containers': { familyPath: '/vaulthost/containers', buyHref: '/vaulthost/checkout/?plan=containers-starter&billing=monthly', buyLabel: 'Checkout containers', customerHref: '/portal/cloud/containers/', staffHref: '/admin/containers/' },
  '/vaulthost/tunnel': { familyPath: '/vaulthost/tunnel', buyHref: '/vaulthost/checkout/?plan=tunnel-starter&billing=monthly', buyLabel: 'Checkout tunnel', customerHref: '/portal/cloud/tunnels/', staffHref: '/admin/tunnels/' },
  '/vaulthost/managed-databases': { familyPath: '/vaulthost/managed-databases', buyHref: '/vaulthost/checkout/?plan=db-starter&billing=monthly', buyLabel: 'Checkout managed DB', customerHref: '/portal/cloud/database/', staffHref: '/admin/databases/' },
  '/vaulthost/database': { familyPath: '/vaulthost/managed-databases', buyHref: '/vaulthost/managed-databases/', buyLabel: 'Open managed DB SKUs', customerHref: '/portal/cloud/database/', staffHref: '/admin/databases/' },
  '/vaulthost/ai-gateway': { familyPath: '/vaulthost/ai-gateway', buyHref: '/vaulthost/checkout/?plan=ai-gateway-starter&billing=monthly', buyLabel: 'Checkout AI Gateway', customerHref: '/portal/cloud/ai/', staffHref: '/admin/ai-governance/' },
  '/vaulthost/cdn': { familyPath: '/vaulthost/cdn', buyHref: '/vaulthost/checkout/?plan=cdn-starter&billing=monthly', buyLabel: 'Checkout CDN policy', customerHref: '/portal/cloud/cdn/', staffHref: '/admin/cdn/' },
  '/vaulthost/waf': { familyPath: '/vaulthost/waf', buyHref: '/vaulthost/checkout/?plan=waf-starter&billing=monthly', buyLabel: 'Checkout WAF policy', customerHref: '/portal/cloud/waf/', staffHref: '/admin/waf/' },
  '/vaulthost/onion': { familyPath: '/vaulthost/onion', buyHref: '/vaulthost/checkout/?plan=onion-hosting-starter&billing=monthly', buyLabel: 'Checkout onion hosting', customerHref: '/portal/cloud/onion/', staffHref: '/admin/onion/' },
  '/vaulthost/backup': { familyPath: '/vaulthost/backup', buyHref: '/vaulthost/checkout/?plan=backup-daily&billing=monthly', buyLabel: 'Checkout backup retainer', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/reseller': { familyPath: '/vaulthost/reseller', buyHref: '/partners/', buyLabel: 'Apply as a partner', customerHref: '/portal/reseller/', staffHref: '/admin/partners/' },
  '/vaulthost/deal-room': { familyPath: '/vaulthost/deal-room', buyHref: '/portal/deal-room/', buyLabel: 'Open deal rooms', customerHref: '/portal/deal-room/', staffHref: '/admin/deal-rooms/' },
  '/vaulthost/retainers': { familyPath: '/vaulthost/retainers', buyHref: '/vaulthost/checkout/?plan=retainer-support-starter&billing=monthly', buyLabel: 'Checkout retainer', customerHref: '/portal/retainers/', staffHref: '/admin/retainers/' },
  '/vaulthost/vaultanalytics': { familyPath: '/vaulthost/vaultanalytics', buyHref: '/vaulthost/checkout/?plan=analytics-starter&billing=monthly', buyLabel: 'Checkout analytics', customerHref: '/portal/analytics/', staffHref: '/admin/analytics/' },
  '/vaulthost/analytics': { familyPath: '/vaulthost/vaultanalytics', buyHref: '/vaulthost/vaultanalytics/', buyLabel: 'Open analytics landing', customerHref: '/portal/analytics/', staffHref: '/admin/analytics/' },
  '/vaulthost/ssl': { familyPath: '/vaulthost/ssl', buyHref: '/vaulthost/checkout/?plan=ssl-dv-starter&billing=annual', buyLabel: 'Checkout DV SSL request', customerHref: '/portal/service/', staffHref: '/admin/services/' },
  '/vaulthost/ddos': { familyPath: '/vaulthost/ddos', buyHref: '/vaulthost/checkout/?plan=ddos-protect-starter&billing=monthly', buyLabel: 'Checkout incident SKU', customerHref: '/portal/support/', staffHref: '/admin/tickets/' },
  '/vaulthost/plans': { familyPath: '/vaulthost/plans', buyHref: '/vaulthost/plans/', buyLabel: 'Browse every SKU', customerHref: '/portal/service/', staffHref: '/admin/plans/' },
  '/vaulthost/pricing': { familyPath: '/vaulthost/pricing', buyHref: '/vaulthost/pricing/', buyLabel: 'Open pricing', customerHref: '/portal/billing/', staffHref: '/admin/plans/' },
  '/vaulthost/services': { familyPath: '/vaulthost/services', buyHref: '/vaulthost/pricing/', customerHref: '/portal/', staffHref: '/admin/services/' },
  '/services': { familyPath: '/services', buyHref: '/contact/', buyLabel: 'Talk to sales', customerHref: '/portal/support/', staffHref: '/admin/leads/', backend: ['A contact lead is a conversation. Hosting still checks out from VaultHost SKUs when a server is required.'] },
  '/services/tech': { familyPath: '/services/tech', buyHref: '/contact/', buyLabel: 'Scope ELSxTech work', customerHref: '/portal/support/', staffHref: '/admin/leads/' },
  '/services/bpo': { familyPath: '/services/bpo', buyHref: '/contact/', buyLabel: 'Scope ELSxBPO coverage', customerHref: '/portal/support/', staffHref: '/admin/leads/' },
  '/services/kpo': { familyPath: '/services/kpo', buyHref: '/contact/', buyLabel: 'Scope ELSxKPO work', customerHref: '/portal/support/', staffHref: '/admin/leads/' },
  '/services/consultancy': { familyPath: '/services/consultancy', buyHref: '/contact/', buyLabel: 'Scope consultancy', customerHref: '/portal/support/', staffHref: '/admin/leads/' },
  '/services/custom-software': { familyPath: '/services/custom-software', buyHref: '/contact/', buyLabel: 'Scope a software build', customerHref: '/portal/support/', staffHref: '/admin/leads/' },
  '/digital-marketing': { familyPath: '/digital-marketing', buyHref: '/contact/', buyLabel: 'Scope digital marketing', customerHref: '/portal/support/', staffHref: '/admin/leads/' },
  '/bpo-kpo': { familyPath: '/bpo-kpo', buyHref: '/contact/', buyLabel: 'Scope BPO or KPO', customerHref: '/portal/support/', staffHref: '/admin/leads/' },
}

function layersFor(workflow: Omit<ServiceWorkflow, 'layers'>): ManagementLayer[] {
  return [
    { id: 'discover', label: 'Public landing', href: `${workflow.path}/`.replace(/\/\/$/, '/'), detail: 'Read the shipped scope, honesty notes, and catalog price.' },
    { id: 'buy', label: workflow.buyLabel, href: workflow.buyHref, detail: 'Sign in if checkout or a scoped conversation is required.' },
    { id: 'fulfill', label: 'Fulfillment', href: '/vaulthost/status/', detail: 'Staff or an adapter complete delivery. The status page probes this control plane only.' },
    { id: 'customer', label: 'Customer desk', href: workflow.customerHref, detail: 'Manage the purchased service after sign-in.', signedIn: true },
    { id: 'staff', label: 'Staff desk', href: workflow.staffHref, detail: 'Staff fulfillment, inventory, and tickets. Requires staff sign-in.', signedIn: true },
    { id: 'support', label: 'Support', href: workflow.supportHref, detail: 'Open a ticket after the account exists.', signedIn: true },
  ]
}

function normalize(path: string): string {
  const trimmed = path.replace(/\/+$/, '') || '/'
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}

function familyForDynamic(path: string): string | undefined {
  if (path.startsWith('/vaulthost/plans/') && path !== '/vaulthost/plans') {
    const plan = getPlan(path.slice('/vaulthost/plans/'.length))
    if (plan) return familyPathForPlan(plan)
  }
  if (path.startsWith('/vaulthost/domains/') && path !== '/vaulthost/domains/transfer' && path !== '/vaulthost/domains/whois') {
    return '/vaulthost/domains'
  }
  if (path.startsWith('/services/')) return path
  if (path.startsWith('/vaulthost/')) {
    const parts = path.split('/')
    if (parts.length >= 3) return `/${parts[1]}/${parts[2]}`
  }
  return undefined
}

export function getServiceWorkflow(path: string): ServiceWorkflow | undefined {
  const normalized = normalize(path)
  const family = familyForDynamic(normalized)
  const exact = PATH_WORKFLOWS[normalized]
  const inherited = family ? PATH_WORKFLOWS[family] : undefined
  const known =
    Boolean(exact) ||
    Boolean(inherited) ||
    normalized.startsWith('/vaulthost/') ||
    normalized.startsWith('/services/') ||
    normalized.startsWith('/industries') ||
    normalized.startsWith('/locations') ||
    normalized === '/digital-marketing' ||
    normalized === '/bpo-kpo' ||
    normalized === '/software' ||
    normalized === '/cloud' ||
    normalized === '/cybersecurity' ||
    normalized === '/ai-solutions' ||
    normalized === '/erp-crm' ||
    normalized === '/elsxtech' ||
    normalized === '/elsxbpo' ||
    normalized === '/elsxkpo' ||
    normalized === '/elsxconsultancy' ||
    normalized === '/website-development' ||
    normalized === '/start' ||
    normalized === '/why-vaulthost'

  if (!known) return undefined

  const planId = normalized.startsWith('/vaulthost/plans/') ? normalized.slice('/vaulthost/plans/'.length) : ''
  const plan = planId ? getPlan(planId) : undefined
  const merged: Omit<ServiceWorkflow, 'layers'> = {
    ...DEFAULT_WORKFLOW,
    ...inherited,
    ...exact,
    path: normalized,
    familyPath: plan ? familyPathForPlan(plan) : exact?.familyPath || inherited?.familyPath || family || DEFAULT_WORKFLOW.familyPath,
    buyHref: plan ? `/vaulthost/checkout/?plan=${plan.id}&billing=${plan.category === 'domains' ? 'annual' : 'monthly'}${plan.category === 'domains' ? '&years=1' : ''}` : exact?.buyHref || inherited?.buyHref || DEFAULT_WORKFLOW.buyHref,
    buyLabel: plan ? `Checkout ${plan.id}` : exact?.buyLabel || inherited?.buyLabel || DEFAULT_WORKFLOW.buyLabel,
  }

  if (
    normalized.startsWith('/services') ||
    normalized.startsWith('/industries') ||
    normalized.startsWith('/locations') ||
    ['/digital-marketing', '/bpo-kpo', '/software', '/cloud', '/cybersecurity', '/ai-solutions', '/erp-crm', '/elsxtech', '/elsxbpo', '/elsxkpo', '/elsxconsultancy', '/website-development', '/start', '/why-vaulthost'].includes(normalized)
  ) {
    merged.buyHref = exact?.buyHref || '/contact/'
    merged.buyLabel = exact?.buyLabel || 'Talk to sales'
    merged.customerHref = '/portal/support/'
    merged.staffHref = '/admin/leads/'
    merged.backend = exact?.backend || [
      'A contact lead is stored for staff follow-up.',
      'If the engagement needs hosting, checkout a VaultHost plan-registry SKU.',
      'Portal support opens after the customer account exists.',
    ]
  }

  if (
    normalized === '/start' ||
    normalized === '/why-vaulthost' ||
    normalized === '/software' ||
    normalized === '/website-development' ||
    normalized === '/elsxtech' ||
    normalized.startsWith('/services/custom-software')
  ) {
    merged.buyHref = '/start/'
    merged.buyLabel = 'Send a project brief'
    merged.staffHref = '/admin/leads/'
  }

  return { ...merged, layers: layersFor(merged) }
}

export function publicPathForKnownPlan(planId: string): string | undefined {
  const plan = getPlan(planId)
  return plan ? publicPathForPlan(plan) : undefined
}
