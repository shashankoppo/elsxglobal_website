import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, Headphones, MapPin, Receipt, ShieldCheck } from 'lucide-react';
import { HomePlanPicker } from '@/components/hosting/home-plan-picker';
import { CONTACT } from '@/lib/contact';
import { formatPaise } from '@/lib/i18n/format';
import { planFeatureLabels } from '@/lib/platform/plan-copy';
import type { PlanDefinition } from '@/lib/platform/plan-registry';

type Item = { title: string; body: string };
type LinkItem = { href: string; label: string };

export type HostingProductPageProps = {
  eyebrow: string;
  title: string;
  highlight: string;
  description: string;
  plans: PlanDefinition[];
  regions: Array<{ id: string; label: string }>;
  taxNote: string;
  quoteHref: string;
  benefits: Item[];
  steps: Item[];
  faqs: Array<{ question: string; answer: string }>;
  links: LinkItem[];
  notes: string[];
  options?: { title: string; items: string[] };
};

export function HostingProductPage(props: HostingProductPageProps) {
  const plans = props.plans.slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const entry = plans.reduce<PlanDefinition | undefined>(
    (low, plan) => (!low || plan.price_monthly_paise < low.price_monthly_paise ? plan : low),
    undefined,
  );
  const cities = props.regions.map((region) => region.label.split(',')[0]);
  const icons = [ShieldCheck, Receipt, Headphones, MapPin];

  return (
    <div className="v4-page min-h-screen bg-ink text-text-primary-v4">
      <section className="relative overflow-hidden border-b border-hairline">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.16),_transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signal">{props.eyebrow}</p>
          <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
            {props.title} <span className="text-signal">{props.highlight}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-text-secondary-v4">{props.description}</p>
          {entry ? (
            <p className="mt-6 text-sm text-text-secondary-v4">
              Starting at <span className="text-xl font-semibold text-text-primary-v4">{formatPaise(entry.price_annual_paise || entry.price_monthly_paise)}/mo</span>
              {entry.price_annual_paise && entry.price_annual_paise < entry.price_monthly_paise ? ' billed annually' : ''}
            </p>
          ) : null}
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <a href="#plans" className="v4-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 text-sm">
              View plans <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <Link href={props.quoteHref} className="v4-btn-secondary inline-flex items-center justify-center px-6 py-3 text-sm">
              Talk to sales
            </Link>
          </div>
          <ul className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-text-secondary-v4">
            {['INR billing', 'Local engineering support', cities.length ? `Hosted in ${cities.join(', ')}` : 'India-first hosting'].map((item) => (
              <li key={item} className="flex items-center gap-2"><Check className="h-4 w-4 text-signal" aria-hidden />{item}</li>
            ))}
          </ul>
        </div>
      </section>

      <section id="plans" className="scroll-mt-20 border-b border-hairline">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-semibold sm:text-4xl">Choose your plan</h2>
          <p className="mx-auto mb-8 mt-3 max-w-2xl text-center text-text-secondary-v4">Prices in INR. {props.taxNote}.</p>
          {plans.length ? (
            <HomePlanPicker
              hideTaxNote
              plans={plans.map((plan) => ({
                id: plan.id,
                name: plan.name,
                monthlyPaise: plan.price_monthly_paise,
                annualPaise: plan.price_annual_paise || plan.price_monthly_paise,
                features: planFeatureLabels(plan.features),
                popular: Boolean(plan.is_popular),
              }))}
            />
          ) : (
            <p className="text-center text-text-secondary-v4">Plans are temporarily unavailable. Contact sales for current pricing.</p>
          )}
        </div>
      </section>

      <section className="border-b border-hairline bg-ink-surface/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-semibold">Why VaultHost</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {props.benefits.map((benefit, index) => {
              const Icon = icons[index % icons.length];
              return (
                <article key={benefit.title} className="rounded-2xl border border-hairline bg-ink-surface p-6">
                  <Icon className="h-6 w-6 text-signal" aria-hidden />
                  <h3 className="mt-4 text-lg font-semibold">{benefit.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{benefit.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-b border-hairline">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-semibold">How to get started</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {props.steps.map((step, index) => (
              <li key={step.title} className="rounded-2xl border border-hairline p-6">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-signal/15 text-sm font-semibold text-signal">{index + 1}</span>
                <h3 className="mt-4 font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{step.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-hairline p-6">
              <h3 className="font-semibold">Available locations</h3>
              <ul className="mt-4 flex flex-wrap gap-2">
                {cities.map((city) => <li key={city} className="rounded-full border border-hairline px-3 py-1.5 text-sm text-text-secondary-v4">{city}</li>)}
              </ul>
              <Link href="/vaulthost/data-centers/" className="mt-4 inline-flex items-center gap-1 text-sm text-signal">See all locations <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
            </div>
            {props.options ? (
              <div className="rounded-2xl border border-hairline p-6">
                <h3 className="font-semibold">{props.options.title}</h3>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {props.options.items.map((item) => <li key={item} className="rounded-full border border-hairline px-3 py-1.5 text-sm text-text-secondary-v4">{item}</li>)}
                </ul>
              </div>
            ) : (
              <div className="rounded-2xl border border-hairline p-6">
                <h3 className="font-semibold">Need help choosing?</h3>
                <p className="mt-3 text-sm text-text-secondary-v4">Email {CONTACT.email.sales} or call {CONTACT.phone.primary}.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="border-b border-hairline">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-semibold">Frequently asked questions</h2>
          <div className="mt-8 space-y-3">
            {props.faqs.map((faq) => (
              <details key={faq.question} className="group rounded-2xl border border-hairline">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-medium">
                  {faq.question}
                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-text-secondary-v4">{faq.answer}</p>
              </details>
            ))}
          </div>
          <div className="mt-10 rounded-2xl bg-ink-surface p-6">
            <h3 className="text-sm font-semibold">Good to know</h3>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-text-secondary-v4">
              {props.notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 rounded-3xl border border-signal/20 bg-signal/5 p-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Ready to get started?</h2>
            <p className="mt-2 text-sm text-text-secondary-v4">Support: {CONTACT.email.support} · {CONTACT.phone.primary}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {entry ? <Link href={`/vaulthost/checkout/?plan=${entry.id}&billing=monthly`} className="v4-btn-primary px-5 py-3 text-sm">Get started</Link> : null}
            <Link href={props.quoteHref} className="v4-btn-secondary px-5 py-3 text-sm">Request a quote</Link>
          </div>
        </div>
        <nav aria-label="Related pages" className="mt-8 flex flex-wrap gap-2 text-sm">
          {props.links.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-full border border-hairline px-3 py-1.5 text-text-secondary-v4 hover:border-signal/40 hover:text-signal">{link.label}</Link>
          ))}
        </nav>
      </section>
    </div>
  );
}
