'use client';
// Rows are built from the plan registry.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Star } from 'lucide-react';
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

const SPEC_ROWS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'CPU', pattern: /vCPU/i },
  { label: 'Memory', pattern: /RAM$/i },
  { label: 'Storage', pattern: /(NVMe|SSD)/i },
  { label: 'Bandwidth', pattern: /bandwidth/i },
  { label: 'Websites', pattern: /website/i },
  { label: 'Mailboxes', pattern: /^\d+ mailboxes/i },
];

const UNIVERSAL = new Set(['Manage from the customer portal', 'Local engineering support']);
const isAddon = (feature: string) => /add-on|available separately/i.test(feature);

export default function CompareClient({ plans }: { plans: ComparePlanRow[] }) {
  const families = useMemo(() => Array.from(new Set(plans.map((plan) => plan.family))), [plans]);
  const [family, setFamily] = useState(families.includes('VPS') ? 'VPS' : families[0]);
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');
  const visible = plans.filter((plan) => plan.family === family);
  const specRows = SPEC_ROWS.filter((row) => visible.some((plan) => plan.features.some((feature) => row.pattern.test(feature))));
  const extras = Array.from(new Set(visible.flatMap((plan) => plan.features))).filter(
    (feature) => !SPEC_ROWS.some((row) => row.pattern.test(feature)) && !UNIVERSAL.has(feature),
  );

  return (
    <section className="border-y border-hairline py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col items-center justify-between gap-4 lg:flex-row">
          <div role="group" aria-label="Product" className="flex flex-wrap justify-center gap-2">
            {families.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={family === name}
                onClick={() => setFamily(name)}
                className={`rounded-full border px-4 py-2 text-sm ${family === name ? 'border-signal bg-signal text-white' : 'border-hairline text-text-secondary-v4 hover:text-text-primary-v4'}`}
              >
                {name}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Billing cycle" className="inline-flex rounded-full border border-hairline bg-ink-surface p-1">
            {(['monthly', 'annual'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={billing === value}
                onClick={() => setBilling(value)}
                className={`rounded-full px-4 py-1.5 text-sm ${billing === value ? 'bg-signal text-white' : 'text-text-secondary-v4'}`}
              >
                {value === 'monthly' ? 'Monthly' : 'Annual'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-hairline bg-ink-surface/50">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-hairline bg-ink-surface-2">
                <th className="sticky left-0 z-10 min-w-[140px] bg-ink-surface-2 p-4 font-semibold text-text-primary-v4">Plan</th>
                {visible.map((plan) => (
                  <th key={plan.id} className="min-w-[170px] p-4 text-center align-top">
                    <div className="flex flex-col items-center gap-1">
                      <span className={`inline-flex items-center gap-1 rounded-full bg-signal/10 px-2 py-0.5 text-xs text-signal ${plan.is_popular ? '' : 'invisible'}`} aria-hidden={!plan.is_popular}><Star className="h-3 w-3 fill-signal" aria-hidden />Popular</span>
                      <span className="font-semibold text-text-primary-v4">{plan.name}</span>
                      <span className="text-2xl font-bold tabular-nums text-text-primary-v4">
                        {paiseToRupees(billing === 'annual' ? plan.price_annual_paise : plan.price_monthly_paise)}
                        <span className="text-xs font-normal text-text-muted-v4">/mo</span>
                      </span>
                      <span className="text-xs font-normal text-text-muted-v4">{billing === 'annual' ? 'Billed annually' : 'Billed monthly'}</span>
                      <Link href={`/vaulthost/checkout/?plan=${plan.id}&billing=${billing}`} className="v4-btn-primary mt-2 px-4 py-2 text-sm">Choose plan</Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {specRows.map((row) => (
                <tr key={row.label} className="border-b border-hairline/50">
                  <td className="sticky left-0 z-10 bg-ink p-4 font-medium text-text-primary-v4">{row.label}</td>
                  {visible.map((plan) => (
                    <td key={plan.id} className="p-4 text-center text-text-secondary-v4">{plan.features.find((feature) => row.pattern.test(feature)) ?? '—'}</td>
                  ))}
                </tr>
              ))}
              {extras.map((feature) => (
                <tr key={feature} className="border-b border-hairline/30">
                  <td className="sticky left-0 z-10 bg-ink p-4 text-text-secondary-v4">{feature}</td>
                  {visible.map((plan) => (
                    <td key={plan.id} className="p-4 text-center text-text-muted-v4">
                      {isAddon(feature) ? 'Add-on' : plan.features.includes(feature) ? <Check className="mx-auto h-4 w-4 text-signal" aria-label="Included" /> : '—'}
                    </td>
                  ))}
                </tr>
              ))}
              {Array.from(UNIVERSAL).map((feature) => (
                <tr key={feature} className="border-b border-hairline/30">
                  <td className="sticky left-0 z-10 bg-ink p-4 text-text-secondary-v4">{feature}</td>
                  {visible.map((plan) => (
                    <td key={plan.id} className="p-4 text-center"><Check className="mx-auto h-4 w-4 text-signal" aria-label="Included" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
