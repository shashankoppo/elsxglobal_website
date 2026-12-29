'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Search } from 'lucide-react';
import { formatPaise } from '@/lib/i18n/format';

export type ConfigPlan = {
  id: string;
  name: string;
  monthlyPaise: number;
  annualPaise: number;
  features: string[];
  popular?: boolean;
  summary?: string;
  cycles?: Array<'monthly' | 'annual'>;
  yearly?: boolean;
};

function annualSavingPercent(monthly: number, annual: number): number {
  return monthly > 0 && annual > 0 && annual < monthly ? Math.round(((monthly - annual) / monthly) * 100) : 0;
}

/** Hero configurator that links straight to checkout with the chosen plan. */
export function PlanConfigurator({ plans, title, options }: { plans: ConfigPlan[]; title: string; options?: string[] }) {
  const [index, setIndex] = useState(Math.max(0, plans.findIndex((plan) => plan.popular)));
  const [picked, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const plan = plans[index] ?? plans[0];
  if (!plan) return null;
  const cycles = plan.cycles?.length ? plan.cycles : (['monthly', 'annual'] as const);
  const cycle = cycles.includes(picked) ? picked : cycles[0];
  const unit = plan.yearly ? '/yr' : '/mo';
  const price = cycle === 'annual' ? plan.annualPaise : plan.monthlyPaise;
  const saving = cycles.length > 1 && !plan.yearly ? annualSavingPercent(plan.monthlyPaise, plan.annualPaise) : 0;

  return (
    <div className="vh-console">
      <div className="vh-console-bar"><i /><i /><i /><span className="ml-2 truncate font-mono">{title}</span></div>
      <div className="space-y-5 p-5 sm:p-6">
        {plans.length > 1 ? (
          <div role="group" aria-label="Choose a plan" className="grid grid-cols-2 gap-2">
            {plans.slice(0, 6).map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${i === index ? 'border-sky-400 bg-sky-400/15 text-white' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'}`}
              >
                <span className="block truncate font-semibold">{item.name}</span>
                <span className="block text-xs text-slate-400">{formatPaise(cycle === 'annual' ? item.annualPaise : item.monthlyPaise)}/mo</span>
              </button>
            ))}
          </div>
        ) : <p className="text-lg font-semibold">{plan.name}</p>}
        {plan.summary ? <p className="text-sm text-slate-400">{plan.summary}</p> : null}
        <ul className="grid gap-2 sm:grid-cols-2">
          {plan.features.slice(0, 4).map((feature) => (
            <li key={feature} className="flex items-start gap-2 rounded-lg bg-white/[0.04] px-3 py-2 text-xs text-slate-200">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden />{feature}
            </li>
          ))}
        </ul>
        {options?.length ? (
          <p className="font-mono text-[11px] leading-relaxed text-slate-400">{options.join('  ·  ')}</p>
        ) : null}
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-5">
          <div>
            {cycles.length > 1 && !plan.yearly ? (
              <div role="group" aria-label="Billing cycle" className="mb-2 inline-flex rounded-lg bg-white/5 p-0.5 text-xs">
                {cycles.map((value) => (
                  <button key={value} type="button" aria-pressed={cycle === value} onClick={() => setCycle(value)} className={`rounded-md px-3 py-1 capitalize ${cycle === value ? 'bg-white/15 text-white' : 'text-slate-400'}`}>{value}</button>
                ))}
              </div>
            ) : null}
            <p className="text-3xl font-bold tabular-nums text-white">{formatPaise(price)}<span className="text-sm font-normal text-slate-400">{unit}</span></p>
            {saving ? <p className="text-xs text-emerald-400">{cycle === 'annual' ? `You save ${saving}% with annual billing` : `Save ${saving}% with annual billing`}</p> : null}
          </div>
          <Link href={`/vaulthost/checkout/?plan=${plan.id}&billing=${cycle}`} className="v4-btn-primary inline-flex items-center gap-2 px-5 py-3 text-sm">
            Configure <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

export type ExplorerItem = { group: string; name: string; body: string; href: string; price: string; meta?: string };

/** Filterable and searchable product catalog. */
export function ProductExplorer({ items, allLabel = 'All' }: { items: ExplorerItem[]; allLabel?: string }) {
  const groups = useMemo(() => Array.from(new Set(items.map((item) => item.group))), [items]);
  const [group, setGroup] = useState(allLabel);
  const [query, setQuery] = useState('');
  const visible = items.filter((item) => {
    const q = query.trim().toLowerCase();
    return (group === allLabel || item.group === group) && (!q || `${item.name} ${item.body} ${item.meta ?? ''}`.toLowerCase().includes(q));
  });
  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {groups.length > 8 ? (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-text-secondary-v4">
              Category
              <select value={group} onChange={(event) => setGroup(event.target.value)} className="rounded-xl border border-hairline bg-ink px-3 py-2 text-sm text-text-primary-v4">
                {[allLabel, ...groups].map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <span className="text-sm text-text-muted-v4" aria-live="polite">{visible.length} of {items.length}</span>
          </div>
        ) : (
          <div role="group" aria-label="Filter products" className="flex flex-wrap gap-2">
            {[allLabel, ...groups].map((name) => (
              <button key={name} type="button" aria-pressed={group === name} onClick={() => setGroup(name)} className="vh-chip">{name}</button>
            ))}
          </div>
        )}
        <label className="flex shrink-0 items-center gap-2 rounded-xl border border-hairline bg-ink px-3 py-2 lg:w-72">
          <Search className="h-4 w-4 text-text-muted-v4" aria-hidden />
          <span className="sr-only">Search products</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products" className="w-full bg-transparent text-sm text-text-primary-v4 outline-none" />
        </label>
      </div>
      {visible.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((item) => (
            <Link key={item.href + item.name} href={item.href} className="vh-card vh-card-hover group flex flex-col p-5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4">{item.group}</span>
              <h3 className="mt-2 font-semibold text-text-primary-v4 group-hover:text-signal">{item.name}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-text-secondary-v4">{item.body}</p>
              <span className="mt-4 flex items-center justify-between border-t border-hairline pt-3 text-sm">
                <span className="font-semibold text-text-primary-v4">{item.price}</span>
                <ArrowRight className="h-4 w-4 text-signal transition-transform group-hover:translate-x-1" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      ) : <p className="rounded-2xl border border-dashed border-hairline p-8 text-center text-sm text-text-secondary-v4">No products match your search.</p>}
    </div>
  );
}

export type TabPanel = { id: string; label: string; title: string; body: string; points: string[]; link: { href: string; label: string }; console: string; rows: Array<[string, string]> };

export function FeatureTabs({ tabs }: { tabs: TabPanel[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const tab = tabs.find((item) => item.id === active) ?? tabs[0];
  if (!tab) return null;
  return (
    <div>
      <div role="tablist" aria-label="Features" className="mb-8 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((item) => (
          <button key={item.id} role="tab" type="button" aria-selected={item.id === tab.id} onClick={() => setActive(item.id)} className="vh-chip shrink-0">{item.label}</button>
        ))}
      </div>
      <div role="tabpanel" className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <h3 className="v4-display text-2xl text-text-primary-v4 sm:text-3xl">{tab.title}</h3>
          <p className="mt-4 leading-relaxed text-text-secondary-v4">{tab.body}</p>
          <ul className="mt-6 space-y-3">
            {tab.points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm text-text-secondary-v4">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-signal/15"><Check className="h-3 w-3 text-signal" aria-hidden /></span>{point}
              </li>
            ))}
          </ul>
          <Link href={tab.link.href} className="v4-btn-secondary mt-8 inline-flex items-center gap-2 px-5 py-2.5 text-sm">{tab.link.label} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <div className="vh-console">
          <div className="vh-console-bar"><i /><i /><i /><span className="ml-2 truncate font-mono">{tab.console}</span></div>
          <dl className="divide-y divide-white/10 px-5">
            {tab.rows.map(([key, value]) => (
              <div key={key} className="flex items-center justify-between gap-4 py-4 text-sm">
                <dt className="text-slate-400">{key}</dt>
                <dd className="text-right font-medium text-slate-100">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}
