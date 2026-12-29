'use client';
// Prices are passed in from the plan registry.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { CloudCalculator } from '@/components/hosting/cloud-calculator';
import { DomainPricingTable } from '@/components/domains/domain-pricing-table';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { paiseToRupees, type BillingCycle, type PlanCategory, type PlanMaturity } from '@/lib/platform/plan-registry';

export type PricingPlanRow = {
  id: string;
  name: string;
  category: PlanCategory;
  maturity: PlanMaturity;
  short_description: string;
  features: string[];
  price_monthly_paise: number;
  price_annual_paise: number;
  is_popular: boolean;
  available_billing_cycles: BillingCycle[];
};

export type PricingFamily = {
  id: string;
  label: string;
  href: string;
  note: string;
  categories: PlanCategory[];
};

type CatalogCycle = 'monthly' | 'annual';

const CATEGORY_ALIASES: Record<string, string> = {
  shared: 'shared_hosting',
  shared_hosting: 'shared_hosting',
  wordpress: 'wordpress',
  vps: 'vps',
  dedicated: 'dedicated',
  email: 'email_hosting',
  email_hosting: 'email_hosting',
  reseller: 'reseller',
  backup: 'backup',
  website_builder: 'website_builder',
  retainer: 'retainer',
  managed_db: 'managed_db',
  database: 'managed_db',
  containers: 'containers',
  object_storage: 'object_storage',
  storage: 'object_storage',
  edge_compute: 'edge_compute',
  workers: 'edge_compute',
  pages: 'pages',
  dns: 'dns',
  kv: 'kv_store',
  kv_store: 'kv_store',
  queues: 'queues',
  analytics: 'analytics',
  tunnels: 'tunnels',
  tunnel: 'tunnels',
  ai_services: 'ai_services',
  'ai-gateway': 'ai_services',
  cdn: 'cdn',
  waf: 'waf',
  marketplace: 'marketplace',
  privacy: 'privacy',
  domains: 'domains',
  cloud: 'custom',
};

function familyIdForCategory(category: PlanCategory): string | null {
  if (
    category === 'shared_hosting' ||
    category === 'wordpress' ||
    category === 'vps' ||
    category === 'dedicated' ||
    category === 'email_hosting' ||
    category === 'reseller' ||
    category === 'backup' ||
    category === 'website_builder' ||
    category === 'retainer' ||
    category === 'domains'
  ) {
    return category;
  }
  if (
    category === 'managed_db' ||
    category === 'containers' ||
    category === 'object_storage' ||
    category === 'edge_compute' ||
    category === 'pages' ||
    category === 'dns' ||
    category === 'kv_store' ||
    category === 'queues' ||
    category === 'analytics' ||
    category === 'tunnels' ||
    category === 'ai_services' ||
    category === 'cdn' ||
    category === 'waf' ||
    category === 'marketplace' ||
    category === 'privacy'
  ) {
    return 'desks';
  }
  return null;
}

function cyclesFor(plan: PricingPlanRow): BillingCycle[] {
  return plan.available_billing_cycles.length > 0
    ? plan.available_billing_cycles
    : ['monthly', 'annual'];
}

function displayPrice(plan: PricingPlanRow, cycle: CatalogCycle): {
  amountPaise: number;
  suffix: string;
  note: string;
  checkoutBilling: string;
} {
  const cycles = cyclesFor(plan);
  if (plan.category === 'domains') {
    return {
      amountPaise: plan.price_annual_paise || plan.price_monthly_paise,
      suffix: '/yr',
      note: `Per year. ${CATALOG_TAX_CARD_NOTE}.`,
      checkoutBilling: 'annual',
    };
  }
  if (cycle === 'annual' && cycles.includes('annual')) {
    return {
      amountPaise: plan.price_annual_paise,
      suffix: '/mo',
      note: `Billed ${paiseToRupees(plan.price_annual_paise * 12)} for 12 months. ${CATALOG_TAX_CARD_NOTE}.`,
      checkoutBilling: 'annual',
    };
  }
  if (!cycles.includes('monthly') && cycles.includes('annual')) {
    return {
      amountPaise: plan.price_annual_paise,
      suffix: '/mo billed annually',
      note: 'Billed annually.',
      checkoutBilling: 'annual',
    };
  }
  return {
    amountPaise: plan.price_monthly_paise,
    suffix: '/mo',
    note: cycles.includes('annual')
      ? `Billed monthly. ${CATALOG_TAX_CARD_NOTE}.`
      : `Monthly billing only. ${CATALOG_TAX_CARD_NOTE}.`,
    checkoutBilling: 'monthly',
  };
}

export function PricingPageClient({
  plans,
  families,
  initialCategory,
}: {
  plans: PricingPlanRow[];
  families: PricingFamily[];
  initialCategory?: string;
}) {
  const resolvedAlias = initialCategory
    ? CATEGORY_ALIASES[initialCategory.trim().toLowerCase()] ?? initialCategory.trim().toLowerCase()
    : undefined;
  const initialFamily =
    resolvedAlias === 'custom'
      ? 'custom'
      : resolvedAlias
        ? familyIdForCategory(resolvedAlias as PlanCategory) ?? 'shared_hosting'
        : 'shared_hosting';

  const [billingCycle, setBillingCycle] = useState<CatalogCycle>('monthly');
  const [activeFamily, setActiveFamily] = useState<string>(
    initialFamily === 'custom' ? 'shared_hosting' : initialFamily
  );

  useEffect(() => {
    if (!resolvedAlias) return;
    const targetId = resolvedAlias === 'custom' ? 'custom-compute' : `family-${initialFamily}`;
    const node = document.getElementById(targetId);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [resolvedAlias, initialFamily]);

  const visibleFamily = families.find((family) => family.id === activeFamily) ?? families[0];
  const familyPlans = useMemo(() => {
    if (!visibleFamily) return [];
    return plans
      .filter((plan) => visibleFamily.categories.includes(plan.category))
      .slice()
      .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise || a.id.localeCompare(b.id));
  }, [plans, visibleFamily]);

  const countFor = (family: PricingFamily) => plans.filter((plan) => family.categories.includes(plan.category)).length;
  const bestSaving = Math.max(0, ...familyPlans.filter((plan) => plan.category !== 'domains' && plan.price_annual_paise > 0 && plan.price_annual_paise < plan.price_monthly_paise).map((plan) => Math.round((1 - plan.price_annual_paise / plan.price_monthly_paise) * 100)));

  return (
    <div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[250px_1fr]">
        <aside className="min-w-0">
          <div className="vh-card p-2 lg:sticky lg:top-24">
            <p className="hidden px-3 pb-2 pt-2 text-xs font-semibold uppercase tracking-wider text-text-muted-v4 lg:block">Products</p>
            <div role="group" aria-label="Product category" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
              {families.map((family) => (
                <button
                  key={family.id}
                  type="button"
                  aria-pressed={activeFamily === family.id}
                  onClick={() => setActiveFamily(family.id)}
                  className={`flex shrink-0 items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    activeFamily === family.id ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-md' : 'text-text-secondary-v4 hover:bg-signal/10 hover:text-text-primary-v4'
                  }`}
                >
                  {family.label}
                  <span className={`rounded-full px-2 text-xs ${activeFamily === family.id ? 'bg-white/20' : 'bg-ink-surface-2 text-text-muted-v4'}`}>{countFor(family)}</span>
                </button>
              ))}
              <a href="#custom-compute" className="flex shrink-0 items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-signal hover:bg-signal/10">
                Custom compute <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          </div>
        </aside>

        {visibleFamily && (
          <div id={`family-${visibleFamily.id}`} className="min-w-0 scroll-mt-24">
            <div className="mb-8 flex flex-col gap-5 border-b border-hairline pb-6 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="v4-display text-3xl text-text-primary-v4">{visibleFamily.label}</h2>
                <p className="mt-2 max-w-xl text-sm text-text-secondary-v4">{visibleFamily.note}</p>
                <Link href={visibleFamily.href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-signal">
                  Learn more <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
              <div role="group" aria-label="Billing cycle" className="inline-flex shrink-0 self-start rounded-full border border-hairline bg-ink-surface p-1 md:self-auto">
                {(['monthly', 'annual'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={billingCycle === value}
                    onClick={() => setBillingCycle(value)}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium capitalize transition-colors ${billingCycle === value ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white' : 'text-text-secondary-v4 hover:text-text-primary-v4'}`}
                  >
                    {value}
                    {value === 'annual' && bestSaving > 0 ? <span className={`rounded-full px-1.5 text-[11px] font-semibold ${billingCycle === 'annual' ? 'bg-white/20' : 'bg-emerald-500/15 text-emerald-500'}`}>-{bestSaving}%</span> : null}
                  </button>
                ))}
              </div>
            </div>
            <p className="mb-6 text-xs text-text-muted-v4">All prices in INR. Annual plans show the monthly equivalent. {CATALOG_TAX_CARD_NOTE}.</p>

            {visibleFamily.categories.length === 1 && visibleFamily.categories[0] === 'domains' ? (
              <DomainPricingTable />
            ) : familyPlans.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {familyPlans.map((plan) => {
                  const price = displayPrice(plan, billingCycle);
                  return (
                    <div key={plan.id} className={`vh-card relative flex h-full w-full flex-col p-6 ${plan.is_popular ? 'vh-card-featured' : 'vh-card-hover'}`}>
                      {plan.maturity !== 'ga' ? (
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-500">{plan.maturity}</p>
                      ) : null}
                      <div className="mb-2 flex items-start justify-between gap-3">
                        <h3 className="text-lg font-semibold tracking-tight text-text-primary-v4">{plan.name}</h3>
                        {plan.is_popular && (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 px-2.5 py-1 text-xs font-semibold text-white">
                            <Sparkles className="h-3 w-3" aria-hidden /> Popular
                          </span>
                        )}
                      </div>
                      <p className="mb-5 text-sm text-text-secondary-v4">{plan.short_description}</p>
                      <div className="flex items-baseline gap-1">
                        <span className="v4-display text-4xl tabular-nums text-text-primary-v4">{paiseToRupees(price.amountPaise)}</span>
                        <span className="text-sm text-text-muted-v4">{price.suffix}</span>
                      </div>
                      <p className="mb-5 mt-1.5 text-xs text-text-muted-v4">{price.note}</p>
                      <ul className="mb-6 flex-1 space-y-2.5 border-t border-hairline pt-5">
                        {plan.features.map((feature) => (
                          <li key={feature} className="flex items-start gap-2.5 text-sm text-text-secondary-v4">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                      {plan.maturity === 'beta' && (
                        <p className="mb-4 text-xs text-text-muted-v4">This plan is in beta. You will confirm its scope at checkout.</p>
                      )}
                      <Link
                        href={plan.category === 'domains'
                          ? `/vaulthost/domains/${plan.id.replace(/^domain-/, '')}/`
                          : `/vaulthost/checkout/?plan=${plan.id}&billing=${price.checkoutBilling}`}
                        className={`inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-center text-sm ${plan.is_popular ? 'v4-btn-primary' : 'v4-btn-secondary'}`}
                      >
                        {plan.category === 'domains' ? `Search ${plan.name.replace(/\s+Domain Registration$/i, '')} domains` : `Choose ${plan.name}`} <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                      </Link>
                      {plan.category !== 'domains' ? <Link href={`/vaulthost/plans/${plan.id}/`} className="mt-3 text-center text-xs text-text-muted-v4 hover:text-signal">Plan details</Link> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-center text-sm text-text-secondary-v4">No plans are available in this category right now. Contact sales for help.</p>
            )}
          </div>
        )}
      </div>

      <div id="custom-compute" className="mt-20 scroll-mt-24">
        <CloudCalculator />
      </div>
    </div>
  );
}

