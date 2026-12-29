import Link from 'next/link';
import { ArrowRight, Check, Layers } from 'lucide-react';
import { PlanConfigurator } from '@/components/vaulthost/interactive-kit';
import { VhButton, VhCta, VhFaq, VhHeading, VhHero, VhSection, VhSteps } from '@/components/vaulthost/kit';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { formatPaise } from '@/lib/i18n/format';
import { planFeatureLabels, planSummary } from '@/lib/platform/plan-copy';
import { getActivePlans, getPlan, type PlanDefinition } from '@/lib/platform/plan-registry';
import { getServiceLanding, type ServiceLanding } from '@/lib/seo/service-catalog';

export function PlanDetail({ plan, service }: { plan: PlanDefinition; service: ServiceLanding }) {
  const features = planFeatureLabels(plan.features);
  const siblings = getActivePlans(plan.category)
    .filter((item) => item.id !== plan.id)
    .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise)
    .slice(0, 4);
  const related = service.related
    .filter((path) => path.startsWith('/vaulthost/') && !path.startsWith('/vaulthost/plans/'))
    .map((path) => ({ path, landing: getServiceLanding(path) }))
    .filter((item) => item.landing)
    .slice(0, 6);
  const paid = plan.price_monthly_paise > 0;

  return (
    <div className="v4-page min-h-screen bg-ink text-text-primary-v4">
      <VhHero
        crumbs={[{ href: '/vaulthost/', label: 'VaultHost' }, { href: '/vaulthost/plans/', label: 'Plans' }, { href: `${service.path}/`, label: plan.name }]}
        eyebrow={service.maturity === 'beta' ? `${service.eyebrow} · Beta` : service.eyebrow}
        icon={Layers}
        title={service.headline}
        description={service.intro}
        actions={<><VhButton href={service.primaryCta.href}>{service.primaryCta.label}</VhButton>{service.secondaryCta ? <VhButton href={service.secondaryCta.href} secondary>{service.secondaryCta.label}</VhButton> : null}</>}
        aside={paid ? (
          <PlanConfigurator
            title={`vaulthost / ${plan.id}`}
            plans={[{ id: plan.id, name: plan.name, monthlyPaise: plan.price_monthly_paise, annualPaise: plan.price_annual_paise || plan.price_monthly_paise, features, summary: planSummary(plan), cycles: plan.available_billing_cycles?.filter((cycle): cycle is 'monthly' | 'annual' => cycle === 'monthly' || cycle === 'annual'), yearly: plan.category === 'ssl' }]}
          />
        ) : undefined}
      >
        {service.honesty ? <p className="vh-card mt-8 max-w-2xl p-4 text-sm text-text-secondary-v4">{service.honesty}</p> : null}
      </VhHero>

      <VhSection>
        <VhHeading eyebrow="What you get" title={`Included in ${plan.name}`} body={`${CATALOG_TAX_CARD_NOTE}.`} />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(service.features.length ? service.features.map((feature) => feature.title) : features).map((feature) => (
            <li key={feature} className="vh-card flex items-center gap-4 p-5">
              <span className="vh-icon"><Check className="h-5 w-5" aria-hidden /></span>
              <span className="font-medium">{feature}</span>
            </li>
          ))}
        </ul>
      </VhSection>

      {service.steps.length ? (
        <VhSection band>
          <VhHeading center eyebrow="How it works" title="Getting started" />
          <VhSteps steps={service.steps.map((step) => ({ title: step.name, body: step.text }))} />
        </VhSection>
      ) : null}

      {siblings.length ? (
        <VhSection>
          <VhHeading eyebrow="Alternatives" title="Other plans in this family" action={{ href: '/vaulthost/compare/', label: 'Compare plans' }} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {siblings.map((item) => (
              <Link key={item.id} href={`/vaulthost/plans/${item.id}/`} className="vh-card vh-card-hover group flex flex-col p-5">
                <h3 className="font-semibold group-hover:text-signal">{item.name}</h3>
                <p className="mt-1.5 flex-1 text-sm text-text-secondary-v4">{planSummary(item)}</p>
                <p className="mt-4 flex items-center justify-between text-sm font-semibold">{item.price_monthly_paise > 0 ? `${formatPaise(item.price_monthly_paise)}/${item.category === 'ssl' ? 'yr' : 'mo'}` : 'Quoted'} <ArrowRight className="h-4 w-4 text-signal" aria-hidden /></p>
              </Link>
            ))}
          </div>
        </VhSection>
      ) : null}

      {service.faqs.length ? <div className="border-t border-hairline"><VhFaq faqs={service.faqs} /></div> : null}

      {related.length ? (
        <nav aria-label="Related pages" className="mx-auto flex max-w-7xl flex-wrap gap-2 px-4 pb-12 sm:px-6 lg:px-8">
          {related.map(({ path, landing }) => (
            <Link key={path} href={`${path}/`} className="vh-chip">{(landing?.planId && getPlan(landing.planId)?.name) || landing?.title.split(' — ')[0]}</Link>
          ))}
        </nav>
      ) : null}

      <VhCta
        title={`Start with ${plan.name}`}
        body="Get started now, or talk to our team about the right fit for you."
        primary={service.primaryCta}
        secondary={{ href: '/contact/', label: 'Contact sales' }}
      />
    </div>
  );
}
