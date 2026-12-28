import { describe, expect, it } from 'vitest'
import { getActivePlans } from '@/lib/platform/plan-registry'
import { getServiceLanding, listServiceSeoRoutes } from '@/lib/seo/service-catalog'
import { getServiceWorkflow } from '@/lib/seo/management-layers'
import {
  getDomainPlanByTldParam,
  listPlanStaticParams,
  listProductLandings,
  listTldStaticParams,
  publicPathForPlan,
} from '@/lib/seo/product-landings'
import { listMarketingLandings } from '@/lib/seo/marketing-landings'
import { allIndexableRoutes } from '@/lib/seo/routes'

describe('dedicated product and service landings', () => {
  it('gives every active plan a dedicated public path and unique title', () => {
    const landings = listProductLandings()
    expect(landings.length).toBe(getActivePlans().length)
    const titles = landings.map((item) => item.title)
    expect(new Set(titles).size).toBe(titles.length)
    for (const plan of getActivePlans()) {
      const path = publicPathForPlan(plan)
      expect(getServiceLanding(path)?.planId).toBe(plan.id)
      expect(getServiceLanding(path)?.description).toMatch(/plan registry|INR|TLD|SKU/i)
    }
  })

  it('keeps domain SKUs on TLD routes and other SKUs on plan routes', () => {
    expect(listTldStaticParams().some((item) => item.tld === 'com')).toBe(true)
    expect(listPlanStaticParams().some((item) => item.planId === 'vps-standard')).toBe(true)
    expect(listPlanStaticParams().some((item) => item.planId.startsWith('domain-'))).toBe(false)
    expect(getDomainPlanByTldParam('in')?.id).toBe('domain-in')
    expect(getServiceLanding('/vaulthost/domains/com')?.primaryCta.href).toMatch(/plan=domain-com/)
    expect(getServiceLanding('/vaulthost/plans/vps-standard')?.primaryCta.href).toMatch(/plan=vps-standard/)
  })

  it('publishes dedicated ELSx service landings that left the generic catch-all', () => {
    for (const path of [
      '/services/tech',
      '/services/bpo',
      '/services/kpo',
      '/services/consultancy',
      '/services/custom-software',
      '/digital-marketing',
      '/bpo-kpo',
    ]) {
      const landing = getServiceLanding(path)
      expect(landing?.features.length).toBeGreaterThanOrEqual(3)
      expect(landing?.faqs.length).toBeGreaterThanOrEqual(3)
      expect(landing?.steps.length).toBeGreaterThanOrEqual(3)
    }
    const titles = listMarketingLandings().map((item) => item.title)
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('indexes dedicated SKU, TLD, and service routes', () => {
    const paths = new Set([
      ...allIndexableRoutes().map((route) => route.path),
      ...listServiceSeoRoutes().map((route) => route.path),
    ])
    expect(paths.has('/vaulthost/plans')).toBe(true)
    expect(paths.has('/vaulthost/plans/vps-standard')).toBe(true)
    expect(paths.has('/vaulthost/domains/com')).toBe(true)
    expect(paths.has('/services/tech')).toBe(true)
    expect(paths.has('/digital-marketing')).toBe(true)
    expect(paths.has('/vaulthost/email')).toBe(true)
    expect(paths.has('/vaulthost/kv')).toBe(true)
  })

  it('maps each dedicated landing to customer and staff management desks', () => {
    const vps = getServiceWorkflow('/vaulthost/plans/vps-standard')
    expect(vps?.customerHref).toBe('/portal/service/')
    expect(vps?.staffHref).toBe('/admin/services/')
    expect(vps?.buyHref).toMatch(/plan=vps-standard/)
    const domain = getServiceWorkflow('/vaulthost/domains/com')
    expect(domain?.customerHref).toBe('/portal/domains/')
    expect(domain?.staffHref).toBe('/admin/domains/')
    const tech = getServiceWorkflow('/services/tech')
    expect(tech?.staffHref).toBe('/admin/leads/')
    expect(JSON.stringify(vps)).not.toMatch(/api-gw|supabase-db|ICANN registrar console/i)
  })
})
