'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react'
import { AnimatedIcon } from '@/components/seo/AnimatedIcon'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { CONTACT } from '@/lib/contact'
import { planFeatureLabels } from '@/lib/platform/plan-copy'
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry'
import type { ServiceLanding as ServiceLandingModel } from '@/lib/seo/service-catalog'
import { getServiceLanding } from '@/lib/seo/service-catalog'

export function ServiceLanding({ service }: { service: ServiceLandingModel }) {
  const plan = service.planId ? getPlan(service.planId) : undefined
  const [openFaq, setOpenFaq] = useState(0)
  const hubPaths = new Set(['/vaulthost/services', '/sops', '/manuals'])
  const related = service.related
    .filter((path) => !hubPaths.has(path))
    .map((path) => {
      const hit = getServiceLanding(path)
      if (hit) {
        const planName = hit.planId ? getPlan(hit.planId)?.name : undefined
        const shortTitle = path === '/vaulthost/plans' ? 'All plans' : hit.title.split(' — ')[0].replace(/\s+(catalog|SKU catalog)$/i, '')
        return { path, title: planName || shortTitle }
      }
      const labels: Record<string, string> = {
        '/services': 'Enterprise services',
        '/docs': 'Documentation',
        '/docs/api': 'API manual',
        '/vaulthost/kb': 'Knowledge base',
        '/vaulthost/services': 'All VaultHost services',
        '/vaulthost/plans': 'All plans',
        '/software': 'Custom software',
        '/cloud': 'Cloud infrastructure',
        '/ai-solutions': 'AI solutions',
        '/erp-crm': 'ERP and CRM',
        '/elsxconsultancy': 'Consultancy',
        '/elsxtech': 'ELSxTech division',
        '/elsxbpo': 'ELSxBPO division',
        '/elsxkpo': 'ELSxKPO division',
        '/contact': 'Contact',
      }
      return { path, title: labels[path] || path }
    })
    .slice(0, 8)

  const priceLabel = plan
    ? plan.category === 'domains'
      ? `${paiseToRupees(plan.price_annual_paise)} / year`
      : `${paiseToRupees(plan.price_monthly_paise)} / mo`
    : null

  return (
    <div className="v4-page bg-ink min-h-screen text-text-primary-v4">
      <section className="relative overflow-hidden border-b border-hairline">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.14),_transparent_55%)]" />
        <div className={`relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 ${plan ? 'grid gap-10 lg:grid-cols-[1fr_340px] lg:items-center' : ''}`}>
          <ScrollReveal>
            <div className="max-w-3xl space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-signal/30 bg-signal/10 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-signal">
                  {service.eyebrow}
                </span>
                {service.maturity === 'beta' && (
                  <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-amber-200">
                    Beta
                  </span>
                )}
                {priceLabel && (
                  <span className="inline-flex items-center rounded-full border border-hairline px-3 py-1 text-[11px] uppercase tracking-[0.14em] text-text-secondary-v4">
                    {priceLabel}
                  </span>
                )}
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.08] tracking-tight">
                {service.headline}
              </h1>
              <p className="text-text-secondary-v4 text-lg sm:text-xl leading-relaxed max-w-2xl">{service.intro}</p>
              {service.honesty && (
                <p className="text-sm text-text-secondary-v4 border border-hairline rounded-xl bg-ink-surface/60 p-4 max-w-2xl">
                  {service.honesty}
                </p>
              )}
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={service.primaryCta.href}
                  className="inline-flex items-center gap-2 rounded-lg bg-signal px-5 py-3 text-sm font-semibold text-white"
                >
                  {service.primaryCta.label}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {service.secondaryCta && (
                  <Link
                    href={service.secondaryCta.href}
                    className="inline-flex items-center rounded-lg border border-hairline px-5 py-3 text-sm font-medium"
                  >
                    {service.secondaryCta.label}
                  </Link>
                )}
              </div>
            </div>
          </ScrollReveal>
          {plan ? (
            <aside className="rounded-2xl border border-hairline bg-ink-surface p-6 shadow-xl">
              <p className="text-sm text-text-muted-v4">{plan.name}</p>
              <p className="mt-2 text-3xl font-semibold">{priceLabel}</p>
              {plan.category !== 'domains' && plan.price_annual_paise > 0 && plan.price_annual_paise < plan.price_monthly_paise ? (
                <p className="mt-1 text-sm text-text-secondary-v4">{paiseToRupees(plan.price_annual_paise)} / mo billed annually</p>
              ) : null}
              <ul className="mt-5 space-y-2">
                {planFeatureLabels(plan.features).slice(0, 6).map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link href={service.primaryCta.href} className="v4-btn-primary mt-6 block px-5 py-3 text-center text-sm">
                {service.primaryCta.label}
              </Link>
              {plan.category !== 'domains' && (plan.available_billing_cycles ?? ['monthly', 'annual']).includes('annual') && !service.primaryCta.href.includes('billing=annual') ? (
                <Link href={`/vaulthost/checkout/?plan=${plan.id}&billing=annual`} className="mt-3 block text-center text-sm text-signal">
                  Choose annual billing
                </Link>
              ) : null}
            </aside>
          ) : null}
        </div>
      </section>

      {service.features.length > 0 && (
        <section className="border-b border-hairline">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs uppercase tracking-[0.18em] text-signal">What you get</p>
              <h2 className="text-2xl sm:text-3xl font-semibold">{plan ? `Included in ${plan.name}` : 'Features and capabilities'}</h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {service.features.map((feature, index) => (
                <ScrollReveal key={feature.title} delay={index * 60}>
                  <article className="rounded-2xl border border-hairline bg-ink-surface/40 p-6 space-y-3 h-full hover:border-signal/30 transition-colors">
                    <AnimatedIcon icon={CheckCircle2} className="h-5 w-5 text-signal" />
                    <h3 className="font-semibold text-lg">{feature.title}</h3>
                    {plan ? null : <p className="text-sm text-text-secondary-v4 leading-relaxed">{feature.body}</p>}
                  </article>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {service.steps.length > 0 && (
        <section className="border-b border-hairline">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs uppercase tracking-[0.18em] text-signal">How it works</p>
              <h2 className="text-2xl sm:text-3xl font-semibold">Getting started</h2>
            </div>
            <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {service.steps.map((step, index) => (
                <li key={step.name} className="rounded-2xl border border-hairline p-6 space-y-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-signal/15 text-sm font-semibold text-signal">
                    {index + 1}
                  </span>
                  <p className="font-semibold">{step.name}</p>
                  <p className="text-sm text-text-secondary-v4 leading-relaxed">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {service.faqs.length > 0 && (
        <section className="border-b border-hairline">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs uppercase tracking-[0.18em] text-signal">FAQ</p>
              <h2 className="text-2xl sm:text-3xl font-semibold">Frequently asked questions</h2>
            </div>
            <div className="space-y-3">
              {service.faqs.map((faq, index) => {
                const open = openFaq === index
                return (
                  <article key={faq.question} className="rounded-2xl border border-hairline">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-4 p-5 text-left"
                      aria-expanded={open}
                      onClick={() => setOpenFaq(open ? -1 : index)}
                    >
                      <h3 className="font-medium">{faq.question}</h3>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open ? <p className="px-5 pb-5 text-sm text-text-secondary-v4 leading-relaxed">{faq.answer}</p> : null}
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      )}

      <section className="border-b border-hairline">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="rounded-3xl border border-signal/20 bg-signal/5 p-8 sm:p-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl font-semibold">Ready when you are</h2>
              <p className="text-sm text-text-secondary-v4">
                Get started now, or talk to our team about the right fit for you.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={service.primaryCta.href}
                className="inline-flex items-center gap-2 rounded-lg bg-signal px-5 py-3 text-sm font-semibold text-white"
              >
                {service.primaryCta.label}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/contact/" className="inline-flex items-center rounded-lg border border-hairline px-5 py-3 text-sm">
                Contact sales
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <h2 className="text-lg font-semibold">Related</h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {related.map((item) => (
              <li key={item.path}>
                <Link
                  href={`${item.path}/`}
                  className="inline-flex rounded-full border border-hairline px-3 py-1.5 text-text-secondary-v4 hover:text-signal hover:border-signal/40"
                >
                  {item.title}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/vaulthost/services/"
                className="inline-flex rounded-full border border-hairline px-3 py-1.5 text-text-secondary-v4 hover:text-signal hover:border-signal/40"
              >
                All VaultHost services
              </Link>
            </li>
            <li>
              <Link
                href="/sops/"
                className="inline-flex rounded-full border border-hairline px-3 py-1.5 text-text-secondary-v4 hover:text-signal hover:border-signal/40"
              >
                SOPs
              </Link>
            </li>
            <li>
              <Link
                href="/manuals/"
                className="inline-flex rounded-full border border-hairline px-3 py-1.5 text-text-secondary-v4 hover:text-signal hover:border-signal/40"
              >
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
