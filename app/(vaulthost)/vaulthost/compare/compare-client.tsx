'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Star } from 'lucide-react';
import { paiseToRupees } from '@/lib/platform/plan-registry';

export type ComparePlanRow = {
  id: string;
  name: string;
  family: string;
  short_description: string;
  price_monthly_paise: number;
  price_annual_paise: number;
  features: string[];
  is_popular: boolean;
};

export default function CompareClient({ plans }: { plans: ComparePlanRow[] }) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');
  const featureRows = useMemo(
    () => Array.from(new Set(plans.flatMap((plan) => plan.features))).sort(),
    [plans]
  );

  const priceFor = (plan: ComparePlanRow) =>
    billing === 'annual' ? plan.price_annual_paise : plan.price_monthly_paise;

  return (
    <section className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-3">
            Hosting SKUs side by side
          </h2>
          <p className="text-text-secondary-v4 max-w-2xl mx-auto text-sm sm:text-base">
            Shared, WordPress, VPS, dedicated, and email plans come from the plan registry.
            List prices are INR. GST follows the billing-country tax profile at checkout.
            Annual amounts are the monthly equivalent when billed annually.
          </p>
        </div>

        <div className="flex items-center justify-center gap-4 mb-8">
          <span
            className={`text-sm font-medium ${billing === 'monthly' ? 'text-text-primary-v4' : 'text-text-muted-v4'}`}
          >
            Monthly
          </span>
          <button
            type="button"
            onClick={() => setBilling(billing === 'monthly' ? 'annual' : 'monthly')}
            className="relative h-7 w-14 rounded-full bg-ink-surface-2 border border-hairline transition-colors"
            aria-label="Toggle monthly or annual billing"
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-signal transition-transform ${
                billing === 'annual' ? 'translate-x-7' : 'translate-x-0.5'
              }`}
            />
          </button>
          <span
            className={`text-sm font-medium ${billing === 'annual' ? 'text-text-primary-v4' : 'text-text-muted-v4'}`}
          >
            Annual
          </span>
        </div>

        <div className="sm:hidden flex items-center justify-between text-xs text-text-muted-v4 px-3 py-2 mb-3 bg-ink-surface rounded-lg border border-hairline">
          <span>Swipe the table to compare every published hosting SKU</span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-hairline bg-ink-surface/50">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-hairline bg-ink-surface-2">
                <th className="p-4 font-semibold text-text-primary-v4 sticky left-0 bg-ink-surface-2 z-10 min-w-[160px]">
                  Plan
                </th>
                {plans.map((plan) => (
                  <th key={plan.id} className="p-4 text-center min-w-[150px]">
                    <div className="flex flex-col items-center gap-1">
                      {plan.is_popular && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-chip bg-signal/10 border border-signal/20 text-xs font-medium text-signal">
                          <Star className="h-2.5 w-2.5 fill-signal" />
                          Catalog pick
                        </span>
                      )}
                      <span className="text-sm font-semibold text-text-primary-v4">{plan.name}</span>
                      <span className="text-xs text-text-muted-v4">{plan.family}</span>
                      <span className="text-lg font-bold mt-1 tabular-nums text-text-primary-v4">
                        {paiseToRupees(priceFor(plan))}
                      </span>
                      <span className="text-xs text-text-muted-v4">/mo</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-hairline/50">
                <td className="p-4 text-sm font-medium sticky left-0 bg-ink z-10 text-text-primary-v4">
                  Summary
                </td>
                {plans.map((plan) => (
                  <td key={plan.id} className="p-4 text-center text-sm text-text-secondary-v4">
                    {plan.short_description}
                  </td>
                ))}
              </tr>
              {featureRows.map((feature, index) => (
                <tr
                  key={feature}
                  className={`border-b border-hairline/30 ${index % 2 === 0 ? 'bg-ink-surface/40' : ''}`}
                >
                  <td className="p-3 text-sm text-text-secondary-v4 sticky left-0 bg-ink z-10">
                    {feature}
                  </td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center text-sm text-text-secondary-v4">
                      {plan.features.includes(feature) ? 'Listed' : '—'}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="p-4 sticky left-0 bg-ink z-10" />
                {plans.map((plan) => (
                  <td key={plan.id} className="p-4 text-center">
                    <Link
                      href={`/vaulthost/checkout/?plan=${plan.id}&billing=${billing}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-btn v4-btn-primary text-sm font-medium"
                    >
                      Order
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-text-muted-v4 text-center">
          Catalog feature strings are shown as published. Static IPv4 is an add-on on VPS SKUs.
          Default fulfillment stays staff-managed until a node adapter is assigned.
        </p>
      </div>
    </section>
  );
}
