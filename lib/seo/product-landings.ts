/**
 * Dedicated public landings for every active plan-registry SKU and TLD.
 * Prices always come from plan-registry paise. No second price table.
 */

import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation'
import {
  getActivePlans,
  getPlan,
  paiseToRupees,
  type PlanCategory,
  type PlanDefinition,
} from '@/lib/platform/plan-registry'
import { planFeatureLabels, planSummary } from '@/lib/platform/plan-copy'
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
  shared_hosting: 'Web hosting',
  vps: 'VPS hosting',
  cloud_vps: 'Cloud VPS',
  wordpress: 'Managed WordPress',
  dedicated: 'Dedicated servers',
  reseller: 'Reseller hosting',
  email_hosting: 'Email hosting',
  website_builder: 'Website builder',
  edge_compute: 'Workers',
  object_storage: 'Object storage',
  ai_services: 'AI services',
  analytics: 'Analytics',
  containers: 'Containers',
  managed_db: 'Managed databases',
  dns: 'DNS hosting',
  tunnels: 'Tunnels',
  pages: 'Pages',
  kv_store: 'KV store',
  queues: 'Queues',
  cloud_vpn: 'Private tunnels',
  retainer: 'Support plans',
  backup: 'Backups',
  domains: 'Domain registration',
  cdn: 'CDN',
  waf: 'WAF',
  marketplace: 'Marketplace',
  privacy: 'Onion hosting',
  ssl: 'SSL certificates',
  ddos: 'DDoS support',
  static_ip: 'Static IPv4',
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
    return 'VaultHost registers domains as a NameSilo reseller. Orders that need manual handling are completed by our team. VaultDNS zones go live after registrar nameserver delegation.'
  }
  if (plan.category === 'cdn' || plan.category === 'waf') {
    return `${plan.name} is in beta and lets you manage ${plan.category === 'cdn' ? 'CDN' : 'WAF'} policies for your account. You will confirm the current scope at checkout.`
  }
  if (plan.id.startsWith('vdr-') || plan.id.startsWith('deal-room')) {
    return 'Deal rooms let you share notes and invite collaborators by email. Advanced VaultVDR features depend on the configuration enabled for your account.'
  }
  if (plan.maturity === 'beta' || plan.maturity === 'alpha') {
    return `${plan.name} is in ${plan.maturity}. You will confirm the current scope at checkout, and our team handles setup.`
  }
  return `Billed in INR. ${CATALOG_TAX_CARD_NOTE}. Setup is staff-managed unless your service is assigned to automated provisioning.`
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
      ? `${tld} domain registration — ${priceLabel}`
      : `${plan.name} — ${categoryLabel} pricing`
  const description =
    plan.category === 'domains'
      ? `Register a ${tld} domain for 1–10 years at ${priceLabel}, billed in INR. ${CATALOG_TAX_CARD_NOTE}. Manage lock, privacy, nameservers, and DNS records from your VaultHost dashboard.`
      : `${planSummary(plan)} ${priceLabel}, billed in INR. ${CATALOG_TAX_CARD_NOTE}.`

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
    eyebrow: plan.category === 'domains' ? `${tld} domains` : categoryLabel,
    headline:
      plan.category === 'domains'
        ? `Register a ${tld} domain`
        : plan.name,
    intro: plan.category === 'domains' ? description : planSummary(plan),
    maturity: plan.maturity === 'beta' || plan.maturity === 'alpha' ? 'beta' : 'ga',
    honesty: honestyForPlan(plan),
    features: planFeatureLabels(plan.features).slice(0, 8).map((feature) => ({
      title: feature,
      body: `Included with ${plan.name}.`,
    })),
    steps:
      plan.category === 'domains'
        ? [
            { name: 'Search your name', text: `Check availability for your ${tld} domain.` },
            { name: 'Choose 1–10 years', text: `Pay the yearly price for each year you select. ${CATALOG_TAX_CARD_NOTE}.` },
            { name: 'Registration', text: 'Your domain is registered through our registrar partner, with our team handling any order that needs review.' },
            { name: 'Manage your domain', text: 'Control lock, privacy, nameservers, DNS records, and renewals from the domain manager.' },
          ]
        : [
            { name: 'Choose your plan', text: `Review what ${plan.name} includes and compare related plans.` },
            { name: 'Check out', text: `Pay securely in INR. ${CATALOG_TAX_CARD_NOTE}. Coupons and wallet credits are applied once payment succeeds.` },
            { name: 'Setup', text: 'Our team sets up your service unless automated provisioning is assigned.' },
            { name: 'Manage in the portal', text: 'Your access details and controls appear in the portal as soon as setup is complete.' },
          ],
    faqs: [
      {
        question: tld ? `How much does a ${tld} domain cost?` : `How much does ${plan.name} cost?`,
        answer: `${plan.name} costs ${priceLabel}. ${CATALOG_TAX_CARD_NOTE}.`,
      },
      {
        question: 'When will my service be ready?',
        answer:
          plan.category === 'domains'
            ? 'Registration starts after payment through our registrar partner. Our team completes any order that needs manual handling.'
            : 'Setup is staff-managed unless your service is assigned to automated provisioning. Access details appear in the portal once setup is complete.',
      },
      {
        question: tld ? 'Where do I manage my domain?' : `Where do I manage ${plan.name}?`,
        answer:
          plan.category === 'domains'
            ? 'Open Domains in the customer portal to manage lock, privacy, nameservers, DNS records, and renewals.'
            : 'Sign in to the customer portal to view and manage your service.',
      },
      {
        question: 'How is tax calculated?',
        answer: 'Tax is calculated at checkout based on your billing country.',
      },
    ],
    primaryCta: { href: checkoutHrefForPlan(plan), label: plan.category === 'domains' ? `Register ${tld}` : 'Get started' },
    secondaryCta: { href: `${familyPath}/`, label: 'Compare plans' },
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
