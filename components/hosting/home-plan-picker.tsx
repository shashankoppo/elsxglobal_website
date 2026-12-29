'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { formatPaise } from '@/lib/i18n/format';

export type HomePlan = {
  id: string;
  name: string;
  monthlyPaise: number;
  annualPaise: number;
  features: string[];
  popular: boolean;
  summary?: string;
};

const saving = (plan: HomePlan) =>
  plan.monthlyPaise > 0 && plan.annualPaise > 0 && plan.annualPaise < plan.monthlyPaise
    ? Math.round(((plan.monthlyPaise - plan.annualPaise) / plan.monthlyPaise) * 100)
    : 0;

export function HomePlanPicker({ plans, hideTaxNote = false }: { plans: HomePlan[]; hideTaxNote?: boolean }) {
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const best = Math.max(0, ...plans.map(saving));
  return (
    <div>
      <div className="flex justify-center">
        <div role="group" aria-label="Billing cycle" className="inline-flex rounded-full border border-hairline bg-ink-surface p-1 shadow-sm">
          {(['monthly', 'annual'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={cycle === value}
              onClick={() => setCycle(value)}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors ${cycle === value ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white' : 'text-text-secondary-v4 hover:text-text-primary-v4'}`}
            >
              {value === 'monthly' ? 'Monthly' : 'Annual'}
              {value === 'annual' && best > 0 ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cycle === 'annual' ? 'bg-white/20' : 'bg-emerald-500/15 text-emerald-500'}`}>Save up to {best}%</span> : null}
            </button>
          ))}
        </div>
      </div>
      <div className={`mx-auto mt-10 grid gap-5 ${plans.length === 1 ? 'max-w-md' : plans.length === 2 ? 'max-w-3xl sm:grid-cols-2' : plans.length === 3 ? 'max-w-5xl md:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
        {plans.map((plan) => {
          const price = cycle === 'monthly' ? plan.monthlyPaise : plan.annualPaise;
          return (
            <div key={plan.id} className={`vh-card relative flex flex-col p-6 ${plan.popular ? 'vh-card-featured xl:-translate-y-2' : 'vh-card-hover'}`}>
              {plan.popular ? <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-1 text-xs font-semibold text-white shadow-lg"><Sparkles className="h-3 w-3" aria-hidden />Most popular</span> : null}
              <h3 className="text-lg font-semibold text-text-primary-v4">{plan.name}</h3>
              {plan.summary ? <p className="mt-1.5 min-h-[2.5rem] text-sm text-text-secondary-v4">{plan.summary}</p> : null}
              <p className="v4-display mt-5 text-4xl tabular-nums text-text-primary-v4">
                {formatPaise(price)}
                <span className="text-sm font-normal text-text-muted-v4">/mo</span>
              </p>
              <p className="mt-1.5 text-xs text-text-muted-v4">
                {cycle === 'annual' ? `${formatPaise(plan.annualPaise * 12)} billed annually` : 'Billed monthly'}
                {cycle === 'annual' && saving(plan) > 0 ? <span className="ml-1.5 font-semibold text-emerald-500">-{saving(plan)}%</span> : null}
              </p>
              <Link href={`/vaulthost/checkout/?plan=${plan.id}&billing=${cycle}`} className={`mt-6 inline-flex items-center justify-center gap-2 px-4 py-3 text-center text-sm ${plan.popular || plans.length === 1 ? 'v4-btn-primary' : 'v4-btn-secondary'}`}>
                Choose {plan.name} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <ul className="mt-6 flex-1 space-y-2.5 border-t border-hairline pt-6">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-text-secondary-v4">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link href={`/vaulthost/plans/${plan.id}/`} className="mt-5 text-xs font-medium text-text-muted-v4 hover:text-signal">View plan details →</Link>
            </div>
          );
        })}
      </div>
      {hideTaxNote ? null : <p className="mt-6 text-center text-xs text-text-muted-v4">{CATALOG_TAX_CARD_NOTE}.</p>}
    </div>
  );
}
