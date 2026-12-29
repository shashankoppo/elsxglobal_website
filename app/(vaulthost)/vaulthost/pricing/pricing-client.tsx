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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-1 mb-8 p-1.5 rounded-full v4-panel max-w-full mx-auto w-fit">
        <button
          type="button"
          onClick={() => setBillingCycle('monthly')}
          className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors ${
            billingCycle === 'monthly'
              ? 'bg-primary text-primary-foreground font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Monthly
        </button>
        <button
          type="button"
          onClick={() => setBillingCycle('annual')}
          className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors ${
            billingCycle === 'annual'
              ? 'bg-primary text-primary-foreground font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Annual
        </button>
      </div>
      <p className="text-center text-sm text-text-secondary-v4 max-w-2xl mx-auto mb-8">
        All prices in INR. Annual plans show the monthly equivalent. {CATALOG_TAX_CARD_NOTE}.
      </p>

      <div className="flex flex-wrap justify-center gap-2 mb-10">
        {families.map((family) => (
          <button
            key={family.id}
            type="button"
            onClick={() => setActiveFamily(family.id)}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
              activeFamily === family.id
                ? 'bg-white text-black font-semibold'
                : 'v4-panel hover:border-v4-hairline-2 text-muted-foreground hover:text-foreground'
            }`}
          >
            {family.label}
          </button>
        ))}
      </div>

      {visibleFamily && (
        <div id={`family-${visibleFamily.id}`} className="mb-16">
          <div className="text-center mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">{visibleFamily.label}</h2>
            <p className="text-sm text-text-secondary-v4 max-w-2xl mx-auto mt-3">{visibleFamily.note}</p>
            <Link
              href={visibleFamily.href}
              className="inline-flex items-center gap-1 text-sm text-signal mt-3"
            >
              Learn more <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {visibleFamily.categories.length === 1 && visibleFamily.categories[0] === 'domains' ? (
            <DomainPricingTable />
          ) : familyPlans.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {familyPlans.map((plan) => {
                const price = displayPrice(plan, billingCycle);
                return (
                  <div
                    key={plan.id}
                    className={`v4-panel p-6 sm:p-8 relative flex flex-col h-full w-full ${
                      plan.is_popular ? 'border-primary ring-1 ring-primary/40' : ''
                    }`}
                  >
                    {plan.maturity !== 'ga' ? (
                      <p className="text-xs uppercase tracking-wider text-amber-300 mb-2">{plan.maturity}</p>
                    ) : null}
                    <div className="flex items-start justify-between mb-3 gap-3">
                      <h3 className="text-xl font-semibold tracking-tight">{plan.name}</h3>
                      {plan.is_popular && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold whitespace-nowrap">
                          <Sparkles className="h-3.5 w-3.5" /> Popular
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-6">{plan.short_description}</p>

                    <div className="mb-6 p-4 rounded-xl bg-background/50 border border-border/50">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl sm:text-4xl font-bold tracking-tight">
                          {paiseToRupees(price.amountPaise)}
                        </span>
                        <span className="text-sm font-medium text-muted-foreground">{price.suffix}</span>
                      </div>
                      <p className="text-xs font-medium text-muted-foreground mt-2">{price.note}</p>
                    </div>

                    <ul className="space-y-3 mb-8 flex-1">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-3 text-sm">
                          <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <span className="text-foreground/90 font-medium">{feature}</span>
                        </li>
                      ))}
                    </ul>

                    {plan.maturity === 'beta' && (
                      <p className="text-xs text-text-muted-v4 mb-4">
                        This plan is in beta. You will confirm its scope at checkout.
                      </p>
                    )}

                    <Link
                      href={plan.category === 'domains'
                        ? `/vaulthost/domains/${plan.id.replace(/^domain-/, '')}/`
                        : `/vaulthost/checkout/?plan=${plan.id}&billing=${price.checkoutBilling}`}
                      className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
                        plan.is_popular
                          ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                          : 'bg-muted/50 hover:bg-muted text-foreground'
                      }`}
                    >
                      {plan.category === 'domains' ? `Search ${plan.name.replace(/\s+Domain Registration$/i, '')} domains` : `Choose ${plan.name}`} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-text-secondary-v4 text-center">
              No plans are available in this category right now. Contact sales for help.
            </p>
          )}
        </div>
      )}

      <div id="custom-compute" className="mb-8">
        <CloudCalculator />
      </div>
    </div>
  );
}
