import { notFound } from 'next/navigation'
import Link from 'next/link'
import { DomainSearch } from '@/components/domains/domain-search'
import { DomainToolPage } from '@/components/domains/domain-tool-page'
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation'
import { domainCheckoutHref, listDomainTlds } from '@/lib/domains/catalog'
import { DomainCalculator } from '@/components/domains/domain-pricing-table'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'
import { getDomainPlanByTldParam, getProductLandingByPlanId, listTldStaticParams, publicPathForPlan } from '@/lib/seo/product-landings'

export const dynamicParams = false

export function generateStaticParams() {
  return listTldStaticParams()
}

export function generateMetadata({ params }: { params: { tld: string } }) {
  const plan = getDomainPlanByTldParam(params.tld)
  if (!plan) return metadataForServicePath('/vaulthost/domains')
  return metadataForServicePath(publicPathForPlan(plan))
}

export default function TldLandingPage({ params }: { params: { tld: string } }) {
  const plan = getDomainPlanByTldParam(params.tld)
  if (!plan) notFound()
  const landing = getProductLandingByPlanId(plan.id)
  if (!landing) notFound()
  const catalog = listDomainTlds()
  const current = catalog.find((row) => row.planId === plan.id)
  if (!current) notFound()
  return (
    <>
      <ServiceSeo path={landing.path} />
      <DomainToolPage
        active="search"
        eyebrow={`${current.tld} domains`}
        title={`Register a ${current.tld} domain`}
        description={`Search for your ${current.tld} name and see registration, renewal, and transfer costs. ${CATALOG_TAX_CARD_NOTE}.`}
        faqs={landing.faqs}
      >
        <DomainSearch preferredTld={current.tld} />
        <div className="mt-10"><DomainCalculator planId={plan.id} /></div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-hairline bg-ink-surface p-6">
            <h2 className="font-medium text-text-primary-v4">Included with {current.tld}</h2>
            <ul className="mt-3 space-y-2 text-sm text-text-secondary-v4">
              <li>Multi-year registration up to 10 years</li>
              <li>Transfer lock and custom nameservers</li>
              <li>DNS record management</li>
              <li>WHOIS privacy where the registrar supports it</li>
              <li>Renewal reminders</li>
            </ul>
            <Link href={domainCheckoutHref(plan.id)} className="mt-5 inline-flex v4-btn-secondary px-4 py-2 text-sm">Go to checkout</Link>
          </div>
          <div className="rounded-2xl border border-hairline bg-ink-surface p-6">
            <h2 className="font-medium text-text-primary-v4">Other extensions</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {catalog.filter((row) => row.planId !== plan.id).map((row) => (
                <Link key={row.planId} href={`/vaulthost/domains/${row.slug}/`} className="rounded-full border border-hairline px-3 py-1 text-sm text-text-secondary-v4 hover:text-text-primary-v4 hover:border-signal">
                  {row.tld}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </DomainToolPage>
    </>
  )
}
