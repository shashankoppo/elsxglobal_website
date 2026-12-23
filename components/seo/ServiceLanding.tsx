import Link from 'next/link'
import { CONTACT } from '@/lib/contact'
import { getPlan } from '@/lib/platform/plan-registry'
import type { ServiceLanding as ServiceLandingModel } from '@/lib/seo/service-catalog'
import { getServiceLanding } from '@/lib/seo/service-catalog'

export function ServiceLanding({ service }: { service: ServiceLandingModel }) {
  const plan = service.planId ? getPlan(service.planId) : undefined
  const hubPaths = new Set(['/vaulthost/services', '/sops', '/manuals'])
  const related = service.related
    .filter((path) => !hubPaths.has(path))
    .map((path) => {
      const hit = getServiceLanding(path)
      if (hit) return { path, title: hit.title }
      const labels: Record<string, string> = {
        '/services': 'Enterprise services',
        '/docs': 'Documentation',
        '/docs/api': 'API manual',
        '/vaulthost/kb': 'Knowledge base',
        '/vaulthost/services': 'All VaultHost services',
        '/software': 'Custom software',
        '/cloud': 'Cloud infrastructure',
        '/ai-solutions': 'AI solutions',
        '/erp-crm': 'ERP and CRM',
        '/elsxconsultancy': 'Consultancy',
      }
      return { path, title: labels[path] || path }
    })
    .slice(0, 8)

  return (
    <div className="v4-page bg-ink min-h-screen text-text-primary-v4">
      <section className="v4-section border-b border-hairline">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-5">
          <p className="text-xs uppercase tracking-[0.2em] text-signal">{service.eyebrow}</p>
          <h1 className="text-3xl sm:text-5xl font-semibold leading-tight">{service.headline}</h1>
          <p className="text-text-secondary-v4 text-base sm:text-lg max-w-3xl">{service.intro}</p>
          <p className="text-xs uppercase tracking-wide text-text-muted-v4">
            Maturity: {service.maturity}
            {plan ? ` · from ₹${(plan.price_monthly_paise / 100).toLocaleString('en-IN')}/mo` : ''}
          </p>
          {service.honesty && (
            <p className="text-sm text-amber-300/90 border border-amber-500/30 rounded-lg p-3 max-w-3xl">
              {service.honesty}
            </p>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={service.primaryCta.href}
              className="rounded bg-signal px-4 py-2 text-sm font-semibold text-black"
            >
              {service.primaryCta.label}
            </Link>
            {service.secondaryCta && (
              <Link href={service.secondaryCta.href} className="rounded border border-hairline px-4 py-2 text-sm">
                {service.secondaryCta.label}
              </Link>
            )}
          </div>
        </div>
      </section>

      {service.features.length > 0 && (
        <section className="v4-section">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid gap-4 md:grid-cols-3">
            {service.features.map((feature) => (
              <article key={feature.title} className="rounded-xl border border-hairline p-5">
                <h2 className="font-semibold">{feature.title}</h2>
                <p className="text-sm text-text-secondary-v4 mt-2">{feature.body}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {service.steps.length > 0 && (
        <section className="v4-section border-y border-hairline">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
            <h2 className="text-2xl font-semibold">How it works</h2>
            <ol className="space-y-3">
              {service.steps.map((step, index) => (
                <li key={step.name} className="rounded-lg border border-hairline p-4">
                  <p className="text-sm font-semibold">
                    {index + 1}. {step.name}
                  </p>
                  <p className="text-sm text-text-secondary-v4 mt-1">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {service.faqs.length > 0 && (
        <section className="v4-section">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
            <h2 className="text-2xl font-semibold">FAQ</h2>
            {service.faqs.map((faq) => (
              <article key={faq.question} className="rounded-lg border border-hairline p-4">
                <h3 className="font-medium">{faq.question}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{faq.answer}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="v4-section border-t border-hairline">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <h2 className="text-xl font-semibold">Related services and manuals</h2>
          <ul className="flex flex-wrap gap-3 text-sm">
            {related.map((item) => (
              <li key={item.path}>
                <Link href={`${item.path}/`} className="text-signal underline">
                  {item.title}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/vaulthost/services/" className="text-signal underline">
                All VaultHost services
              </Link>
            </li>
            <li>
              <Link href="/sops/" className="text-signal underline">
                SOPs
              </Link>
            </li>
            <li>
              <Link href="/manuals/" className="text-signal underline">
                Manuals
              </Link>
            </li>
          </ul>
          <p className="text-xs text-text-muted-v4">
            {CONTACT.company.legal} · {CONTACT.email.support} · {CONTACT.phone.primary}
          </p>
        </div>
      </section>
    </div>
  )
}
