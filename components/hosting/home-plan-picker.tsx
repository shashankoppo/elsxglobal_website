'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { formatPaise } from '@/lib/i18n/format';

export type HomePlan = {
  id: string;
  name: string;
  monthlyPaise: number;
  annualPaise: number;
  features: string[];
  popular: boolean;
};

export function HomePlanPicker({ plans, hideTaxNote = false }: { plans: HomePlan[]; hideTaxNote?: boolean }) {
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  return (
    <div>
      <div className="flex justify-center">
        <div role="group" aria-label="Billing cycle" className="inline-flex rounded-full border border-hairline bg-ink-surface p-1">
          {(['monthly', 'annual'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={cycle === value}
              onClick={() => setCycle(value)}
              className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${cycle === value ? 'bg-signal text-white' : 'text-text-secondary-v4 hover:text-text-primary-v4'}`}
            >
              {value === 'monthly' ? 'Monthly' : 'Annual'}
            </button>
          ))}
        </div>
      </div>
      <div className={`mx-auto mt-8 grid gap-5 ${plans.length === 1 ? 'max-w-md' : plans.length === 2 ? 'max-w-3xl sm:grid-cols-2' : plans.length === 3 ? 'max-w-5xl md:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
        {plans.map((plan) => (
          <div key={plan.id} className={`relative flex flex-col rounded-2xl border bg-ink-surface p-6 ${plan.popular ? 'border-signal shadow-lg' : 'border-hairline'}`}>
            {plan.popular ? <span className="absolute -top-3 left-6 rounded-full bg-signal px-3 py-1 text-xs font-semibold text-white">Most popular</span> : null}
            <h3 className="text-lg font-semibold text-text-primary-v4">{plan.name}</h3>
            <p className="mt-4 text-3xl font-semibold text-text-primary-v4">
              {formatPaise(cycle === 'monthly' ? plan.monthlyPaise : plan.annualPaise)}
              <span className="text-sm font-normal text-text-muted-v4">/mo</span>
            </p>
            <p className="mt-1 text-xs text-text-muted-v4">{cycle === 'annual' ? 'Billed annually' : 'Billed monthly'}</p>
            <ul className="mt-6 flex-1 space-y-2.5">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden />
                  {feature}
                </li>
              ))}
            </ul>
            <Link href={`/vaulthost/checkout/?plan=${plan.id}&billing=${cycle}`} className={`mt-6 px-4 py-2.5 text-center text-sm ${plan.popular || plans.length === 1 ? 'v4-btn-primary' : 'v4-btn-secondary'}`}>
              Choose {plan.name}
            </Link>
            <Link href={`/vaulthost/plans/${plan.id}/`} className="mt-3 text-center text-xs text-text-muted-v4 hover:text-text-primary-v4">Plan details</Link>
          </div>
        ))}
      </div>
      {hideTaxNote ? null : <p className="mt-5 text-center text-xs text-text-muted-v4">{CATALOG_TAX_CARD_NOTE}.</p>}
    </div>
  );
}
