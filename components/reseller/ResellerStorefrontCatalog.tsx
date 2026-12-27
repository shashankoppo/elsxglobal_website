'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { formatInrFromPaise } from '@/lib/modules/reseller/tax-presentation';
import type { PublicStorefrontPlan } from '@/lib/modules/reseller/storefront-types';
import {
  checkoutHrefWithCycle,
  presentStorefrontFeature,
  presentStorefrontMaturity,
  presentStorefrontSummary,
  storefrontFamilyLabel,
  storefrontFamilyRank,
} from '@/lib/modules/reseller/storefront-present';

function groupCatalog(catalog: PublicStorefrontPlan[]) {
  const groups = new Map<string, PublicStorefrontPlan[]>();
  for (const plan of catalog) {
    const key = plan.category || 'catalog';
    const list = groups.get(key) || [];
    list.push(plan);
    groups.set(key, list);
  }
  return Array.from(groups.entries())
    .sort((a, b) => storefrontFamilyRank(a[0]) - storefrontFamilyRank(b[0]))
    .map(([category, plans]) => ({ category, plans }));
}

export function ResellerStorefrontCatalog({
  catalog,
  accent,
  ink,
  empty,
}: {
  catalog: PublicStorefrontPlan[];
  accent: string;
  ink: string;
  empty: boolean;
}) {
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [family, setFamily] = useState('all');
  const groups = useMemo(() => groupCatalog(catalog), [catalog]);
  const visible = family === 'all' ? groups : groups.filter((group) => group.category === family);

  return (
    <section id="plans" className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Catalog</p>
          <h2 className="text-3xl font-semibold tracking-tight text-white">Plans and list prices</h2>
          <p className="text-sm leading-relaxed text-slate-400">
            These are registry list prices in INR. Checkout stays on VaultHost. Tax follows the buyer billing
            country. After payment, staff fulfill the order and deliver credentials.
          </p>
        </div>
        <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-1 text-sm">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`rounded-full px-4 py-1.5 ${cycle === 'monthly' ? 'bg-white text-slate-950' : 'text-slate-300'}`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setCycle('annual')}
            className={`rounded-full px-4 py-1.5 ${cycle === 'annual' ? 'bg-white text-slate-950' : 'text-slate-300'}`}
          >
            Annual
          </button>
        </div>
      </div>

      {empty || catalog.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-white/5 p-6 text-sm text-slate-400">
          No list-price plans are published on this catalog right now.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFamily('all')}
              className={`rounded-full border px-3 py-1.5 text-xs ${
                family === 'all' ? 'border-white bg-white text-slate-950' : 'border-white/15 text-slate-300'
              }`}
            >
              All products
            </button>
            {groups.map((group) => (
              <button
                key={group.category}
                type="button"
                onClick={() => setFamily(group.category)}
                className={`rounded-full border px-3 py-1.5 text-xs ${
                  family === group.category ? 'border-white bg-white text-slate-950' : 'border-white/15 text-slate-300'
                }`}
              >
                {storefrontFamilyLabel(group.category)}
              </button>
            ))}
          </div>

          {visible.map((group) => (
            <div key={group.category} id={`family-${group.category}`} className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-lg font-semibold text-white">{storefrontFamilyLabel(group.category)}</h3>
                <p className="text-xs text-slate-500">{group.plans.length} plans</p>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {group.plans.map((plan) => {
                  const annual = cycle === 'annual' && plan.price_annual_paise;
                  const price = annual ? plan.price_annual_paise || plan.price_monthly_paise : plan.price_monthly_paise;
                  const maturity = presentStorefrontMaturity(plan.maturity);
                  return (
                    <article
                      key={plan.id}
                      className={`flex h-full flex-col rounded-2xl border p-5 ${
                        plan.is_popular
                          ? 'border-white/25 bg-white/[0.07] shadow-[0_0_0_1px_rgba(255,255,255,0.04)]'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="text-lg font-semibold text-white">{plan.name}</h4>
                          {maturity ? <p className="mt-1 text-[11px] text-amber-300">{maturity}</p> : null}
                        </div>
                        {plan.is_popular ? (
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                            style={{ background: accent, color: ink }}
                          >
                            Popular
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-4 text-3xl font-semibold tracking-tight" style={{ color: accent }}>
                        {formatInrFromPaise(price)}
                        <span className="ml-1 text-sm font-medium text-slate-400">/mo</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {cycle === 'annual' && plan.price_annual_paise
                          ? 'Effective monthly rate when billed yearly'
                          : plan.price_annual_paise
                            ? `${formatInrFromPaise(plan.price_annual_paise)}/mo billed yearly`
                            : 'Billed monthly'}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-slate-400">
                        {presentStorefrontSummary(plan.short_description)}
                      </p>
                      {plan.features.length > 0 ? (
                        <ul className="mt-4 space-y-2 text-sm text-slate-300">
                          {plan.features.map((feature) => (
                            <li key={feature} className="flex gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
                              <span>{presentStorefrontFeature(feature)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      <Link
                        href={checkoutHrefWithCycle(plan.checkout_href, cycle)}
                        className="mt-6 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold"
                        style={{ background: accent, color: ink }}
                      >
                        Continue to checkout
                      </Link>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
