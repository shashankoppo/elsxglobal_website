/**
 * Dedicated public landings for every active plan-registry SKU and TLD.
 * Prices always come from plan-registry paise. No second price table.
 */

import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_NOTE } from '@/lib/billing/catalogTaxPresentation'
import {
  getActivePlans,
  getPlan,
  paiseToRupees,
  type PlanCategory,
  type PlanDefinition,
} from '@/lib/platform/plan-registry'
import type { ServiceLanding } from '@/lib/seo/service-catalog'

const FAMILY_PATH: Record<PlanCategory, string> = {
  shared_hosting: '/vaulthost/shared',
  vps: '/vaulthost/vps',
  cloud_vps: '/vaulthost/vps',
  wordpress: '/vaulthost/wordpress',
  dedicated: '/vaulthost/dedicated',
  reseller: '/vaulthost/reseller',
  email_hosting: '/vaulthost/email',
  website_builder: '/vaulthost/website-builder',
  edge_compute: '/vaulthost/workers',
  object_storage: '/vaulthost/storage',
  ai_services: '/vaulthost/ai-gateway',
  analytics: '/vaulthost/vaultanalytics',
  containers: '/vaulthost/containers',
  managed_db: '/vaulthost/managed-databases',
  dns: '/vaulthost/dns',
  tunnels: '/vaulthost/tunnel',
  pages: '/vaulthost/pages',
  kv_store: '/vaulthost/kv',
  queues: '/vaulthost/queues',
  cloud_vpn: '/vaulthost/tunnel',
  retainer: '/vaulthost/retainers',
  backup: '/vaulthost/backup',
  domains: '/vaulthost/domains',
  cdn: '/vaulthost/cdn',
  waf: '/vaulthost/waf',
  marketplace: '/vaulthost/pricing',
  privacy: '/vaulthost/onion',
  ssl: '/vaulthost/ssl',
  ddos: '/vaulthost/ddos',
  static_ip: '/vaulthost/addons/dedicated-ip',
}

const CATEGORY_LABEL: Record<PlanCategory, string> = {
  shared_hosting: 'shared hosting',
  vps: 'VPS hosting',
  cloud_vps: 'cloud VPS',
  wordpress: 'managed WordPress',
  dedicated: 'dedicated metal',
  reseller: 'reseller hosting',
  email_hosting: 'email hosting',
  website_builder: 'website builder',
  edge_compute: 'worker inventory',
  object_storage: 'object storage',
  ai_services: 'AI Gateway',
  analytics: 'analytics',
  containers: 'container inventory',
  managed_db: 'managed database',
  dns: 'DNS zones',
  tunnels: 'tunnel inventory',
  pages: 'Pages inventory',
  kv_store: 'KV store',
  queues: 'queue inventory',
  cloud_vpn: 'private tunnel',
  retainer: 'staff retainer',
  backup: 'backup retainer',
  domains: 'domain registration',
  cdn: 'CDN policy',
  waf: 'WAF policy',
  marketplace: 'marketplace seat',
  privacy: 'onion hosting',
  ssl: 'SSL request',
  ddos: 'DDoS incident SKU',
  static_ip: 'static IPv4',
}

export type ProductLanding = ServiceLanding & {
  planId: string
  familyPath: string
  priceLabel: string
  checkoutHref: string
  categoryLabel: string
  siblingPaths: string[]
}

export function tldSlugFromPlan(plan: PlanDefinition): string {
  return plan.id.replace(/^domain-/, '')
}

export function familyPathForPlan(plan: PlanDefinition): string {
  if (plan.id.startsWith('vdr-') || plan.id.startsWith('deal-room')) return '/vaulthost/deal-room'
  return FAMILY_PATH[plan.category] ?? '/vaulthost/pricing'
}

export function publicPathForPlan(plan: PlanDefinition): string {
  if (plan.category === 'domains') return `/vaulthost/domains/${tldSlugFromPlan(plan)}`
  return `/vaulthost/plans/${plan.id}`
}

export function checkoutHrefForPlan(plan: PlanDefinition): string {
  const cycles = plan.available_billing_cycles ?? ['monthly', 'annual']
  if (plan.category === 'domains') {
    return `/vaulthost/checkout/?plan=${plan.id}&billing=annual&years=1`
  }
  if (cycles.includes('monthly')) {
    return `/vaulthost/checkout/?plan=${plan.id}&billing=monthly`
  }
  return `/vaulthost/checkout/?plan=${plan.id}&billing=annual`
}

function priceLabelForPlan(plan: PlanDefinition): string {
  if (plan.category === 'domains') {
    return `${paiseToRupees(plan.price_annual_paise)} / year`
  }
  if (plan.price_monthly_paise === 0) return 'Quoted'
  return `${paiseToRupees(plan.price_monthly_paise)} / mo`
}

function honestyForPlan(plan: PlanDefinition): string {
  if (plan.category === 'domains') {
    return 'This TLD is a catalog registration SKU. Fulfillment is staff or the NameSilo adapter when domain purchasing is enabled. VaultHost is a reseller workflow, not an ICANN registrar. DNS zones stay on a separate desk and need registrar nameserver delegation.'
  }
  if (plan.category === 'cdn' || plan.category === 'waf') {
    return `${plan.name} stores account policy inventory. A live global ${plan.category === 'cdn' ? 'CDN' : 'WAF'} fleet, counted PoP map, and published block rates are not claimed.`
  }
  if (plan.id.startsWith('vdr-') || plan.id.startsWith('deal-room')) {
    return 'Deal rooms are signed-in notes and email invites. VaultVDR bind needs a configured adapter. Watermarks are catalog labels until that adapter is live.'
  }
  if (plan.maturity === 'beta' || plan.maturity === 'alpha') {
    return `${plan.id} is ${plan.maturity}. Checkout asks you to confirm the published scope. Default fulfillment is staff-managed until a node adapter is assigned.`
  }
  return `${plan.id} is a plan-registry SKU. Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. Default fulfillment is staff-managed until a node adapter is assigned. Catalog feature bullets are labels until fulfillment records them.`
}

function groupForPlan(plan: PlanDefinition): ServiceLanding['group'] {
  if (['object_storage', 'managed_db', 'kv_store', 'queues', 'analytics'].includes(plan.category)) return 'data'
  if (['dns', 'tunnels', 'cdn', 'waf', 'ddos', 'ssl', 'static_ip', 'domains'].includes(plan.category)) return 'network'
  if (plan.category === 'ai_services') return 'ai'
  if (['reseller', 'marketplace', 'retainer'].includes(plan.category)) return 'channel'
  return 'compute'
}

function relatedForPlan(plan: PlanDefinition): string[] {
  const family = familyPathForPlan(plan)
  const siblings = getActivePlans(plan.category)
    .filter((item) => item.id !== plan.id)
    .slice(0, 4)
    .map(publicPathForPlan)
  return Array.from(new Set([family, '/vaulthost/plans', '/vaulthost/pricing', '/vaulthost/services', ...siblings])).slice(0, 8)
}

function landingForPlan(plan: PlanDefinition): ProductLanding {
  const path = publicPathForPlan(plan)
  const familyPath = familyPathForPlan(plan)
  const categoryLabel = CATEGORY_LABEL[plan.category]
  const priceLabel = priceLabelForPlan(plan)
  const tld = plan.category === 'domains' ? plan.name.replace(/\s+Domain Registration$/i, '') : ''
  const title =
    plan.category === 'domains'
      ? `${tld} domain registration — ${plan.id} INR checkout`
      : `${plan.name} ${categoryLabel} — ${plan.id} INR checkout`
  const description =
    plan.category === 'domains'
      ? `Buy ${tld} registration as ${plan.id} from the plan registry for 1–10 years. One-year list price ${priceLabel}. ${CATALOG_TAX_CARD_NOTE}. Availability is checked only when the registrar API answers. Staff or the registrar adapter complete fulfillment.`
      : `${plan.short_description} SKU ${plan.id}. List price ${priceLabel} from the plan registry. ${CATALOG_TAX_NOTE}`

  return {
    slug: path.replace(/^\//, '').replace(/\//g, '-'),
    path,
    group: groupForPlan(plan),
    title,
    description,
    keywords: [
      plan.name,
      plan.id,
      `${categoryLabel} India`,
      'VaultHost plan registry',
      'INR checkout',
      tld ? `${tld} domain registration India` : `${plan.id} pricing`,
    ],
    eyebrow: plan.category === 'domains' ? `${tld} domains` : plan.id,
    headline:
      plan.category === 'domains'
        ? `${tld} registration from the catalog. DNS stays a separate desk.`
        : `${plan.name} is the ${plan.id} SKU. Fulfillment waits on staff or an adapter.`,
    intro: description,
    maturity: plan.maturity === 'beta' || plan.maturity === 'alpha' ? 'beta' : 'ga',
    honesty: honestyForPlan(plan),
    features: plan.features.slice(0, 8).map((feature) => ({
      title: feature,
      body: `${feature} is a catalog label on ${plan.id}. Delivery is recorded on the signed-in service after fulfillment.`,
    })),
    steps:
      plan.category === 'domains'
        ? [
            { name: 'Check the name', text: `Open /vaulthost/domains, search the ${tld} name, then continue only if the registrar answers.` },
            { name: 'Checkout 1–10 years', text: `Sign in and buy ${plan.id}. The payable total is the year price times the term. ${CATALOG_TAX_CARD_NOTE}.` },
            { name: 'Wait for fulfillment', text: 'The service stays pending provisioning until staff or the registrar adapter records the outcome.' },
            { name: 'Manage after delivery', text: 'Lock, nameservers, transfer-code email, and renewal sit on /portal/domains. DNS zones need a DNS plan.' },
          ]
        : [
            { name: 'Review the SKU', text: `Read ${plan.id} features and the family page ${familyPath}.` },
            { name: 'Checkout in INR', text: `Open checkout for ${plan.id}. ${CATALOG_TAX_CARD_NOTE}. Coupons and wallet credits commit only after the order is claimed.` },
            { name: 'Staff or adapter fulfillment', text: 'Default fulfillment is staff-managed until a node adapter is assigned. Do not expect instant runtime on a beta inventory SKU.' },
            { name: 'Open the portal desk', text: 'Credentials, console, and live controls appear on the portal only after they are recorded.' },
          ],
    faqs: [
      {
        question: `What does ${plan.id} cost?`,
        answer: `${plan.name} lists ${priceLabel} in the plan registry. ${CATALOG_TAX_NOTE}`,
      },
      {
        question: `Is ${plan.id} fulfilled instantly?`,
        answer:
          plan.category === 'domains'
            ? 'No. Payment claims the order and stores a pending-provisioning service. Staff or the NameSilo adapter register the name when purchasing is enabled.'
            : 'Default fulfillment is staff-managed until a node adapter is assigned. The portal shows credentials and live controls only after they are recorded.',
      },
      {
        question: `Where do I manage ${plan.id} after payment?`,
        answer:
          plan.category === 'domains'
            ? 'Sign in to /portal/domains after delivery. DNS records stay on the DNS desk. Certificates stay a separate request.'
            : `Sign in to the portal desk for this account. The family landing ${familyPath} explains what ships today for this product.`,
      },
      {
        question: 'Does this page invent a second price?',
        answer: 'No. List prices are registry paise converted to rupees. Tax at checkout follows the buyer billing country.',
      },
    ],
    primaryCta: { href: checkoutHrefForPlan(plan), label: plan.category === 'domains' ? `Checkout ${tld}` : `Checkout ${plan.id}` },
    secondaryCta: { href: `${familyPath}/`, label: 'Open family landing' },
    related: relatedForPlan(plan),
    planId: plan.id,
    familyPath,
    priceLabel,
    checkoutHref: checkoutHrefForPlan(plan),
    categoryLabel,
    siblingPaths: getActivePlans(plan.category)
      .filter((item) => item.id !== plan.id)
      .map(publicPathForPlan),
  }
}

const PRODUCT_LANDINGS: ProductLanding[] = getActivePlans().map(landingForPlan)
const BY_PATH = new Map(PRODUCT_LANDINGS.map((item) => [item.path, item]))
const BY_PLAN = new Map(PRODUCT_LANDINGS.map((item) => [item.planId, item]))

export function listProductLandings(): ProductLanding[] {
  return PRODUCT_LANDINGS
}

export function getProductLanding(path: string): ProductLanding | undefined {
  const normalized = path.replace(/\/+$/, '') || '/'
  return BY_PATH.get(normalized)
}

export function getProductLandingByPlanId(planId: string): ProductLanding | undefined {
  return BY_PLAN.get(planId)
}

export function getDomainPlanByTldParam(tldParam: string): PlanDefinition | undefined {
  const slug = tldParam.replace(/^\./, '').toLowerCase()
  const plan = getPlan(`domain-${slug}`)
  if (!plan || plan.category !== 'domains' || plan.is_active === false) return undefined
  return plan
}

export function listPlanStaticParams(): Array<{ planId: string }> {
  return getActivePlans()
    .filter((plan) => plan.category !== 'domains')
    .map((plan) => ({ planId: plan.id }))
}

export function listTldStaticParams(): Array<{ tld: string }> {
  return getActivePlans('domains').map((plan) => ({ tld: tldSlugFromPlan(plan) }))
}

export function listProductSeoRoutes(): Array<{ path: string; changeFrequency: 'weekly'; priority: number }> {
  return [
    { path: '/vaulthost/plans', changeFrequency: 'weekly', priority: 0.9 },
    ...PRODUCT_LANDINGS.map((item) => ({
      path: item.path,
      changeFrequency: 'weekly' as const,
      priority: item.path.startsWith('/vaulthost/domains/') ? 0.72 : 0.68,
    })),
  ]
}
