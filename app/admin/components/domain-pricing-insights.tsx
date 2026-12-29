'use client';

import { useState } from 'react';
import { AutoToolbar, DeskPager, DeskToolbar, useAutoDesk, useDesk } from './desk-kit';
import { Margin, PriceCell } from './domain-manage';
import { Kpi } from './report-kit';
import { fieldLabel } from '@/lib/admin/deskFilters';
import { bpsLabel, summarizeEconomics, type ExtensionEconomics } from '@/lib/domains/economics';
import { formatPaise } from '@/lib/i18n/format';

const KINDS = [['register', 'Registration'], ['renew', 'Renewal'], ['transfer', 'Transfer']] as const;

export function PricingSummary({ list }: { list: ExtensionEconomics[] }) {
  const s = summarizeEconomics(list);
  return (
    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
      <Kpi label="On sale" value={`${s.onSale} / ${s.total}`} hint={`${s.promos} promotions live`} />
      <Kpi label="Costs synced" value={`${s.costed} / ${s.total}`} hint={s.costed < s.total ? 'Sync costs to see margins' : 'All extensions costed'} />
      <Kpi label="Avg registration margin" value={<Margin bps={s.registerBps} />} />
      <Kpi label="Avg renewal margin" value={<Margin bps={s.renewBps} />} />
      <Kpi label="Avg transfer margin" value={<Margin bps={s.transferBps} />} />
      <Kpi label="Raised to floor" value={s.floored} hint="Priced below the minimum markup" />
    </div>
  );
}

export function useRateDesk(list: ExtensionEconomics[]) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const needle = q.trim().toLowerCase();
  const rows = list.filter((e) => {
    if (needle && !`${e.tld} ${e.rate.category} ${e.row.note}`.toLowerCase().includes(needle)) return false;
    if (status === 'on') return e.row.enabled;
    if (status === 'off') return !e.row.enabled;
    if (status === 'promo') return Boolean(e.row.promoPaise);
    if (status === 'nocost') return !e.register.cost;
    if (status === 'low') return KINDS.some(([k]) => e[k].marginBps != null && e[k].marginBps! < 1500);
    if (status === 'floor') return KINDS.some(([k]) => e[k].floored);
    return true;
  });
  const desk = useDesk(rows, {
    desk: 'domain-rates', local: true, source: list,
    amount: (e) => e.register.sell / 100, amountLabel: 'Registration price', noTotal: true,
    facets: [
      { key: 'category', label: 'Category', value: (e) => e.rate.category },
      { key: 'mode', label: 'Pricing mode', value: (e) => e.row.mode, options: [{ value: 'fixed', label: 'Fixed' }, { value: 'cost_plus', label: 'Cost-plus' }] },
      { key: 'featured', label: 'Featured', value: (e) => (e.row.featured ? 'yes' : 'no'), options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
      { key: 'privacy', label: 'Privacy', value: (e) => (e.row.privacySupported ? 'yes' : 'no'), options: [{ value: 'yes', label: 'Supported' }, { value: 'no', label: 'Not supported' }] },
      { key: 'jump', label: 'Renewal increase', value: () => '', options: [{ value: 'up', label: 'Renewal costs more' }, { value: 'big', label: 'More than 25% higher' }, { value: 'same', label: 'Same or lower' }],
        match: (e, v) => (v === 'up' ? e.renewalJumpBps > 0 : v === 'big' ? e.renewalJumpBps > 2500 : e.renewalJumpBps <= 0) },
    ],
    sorts: [
      { key: 'tld', label: 'Extension', value: (e) => e.tld, dir: 'asc' },
      { key: 'price', label: 'Registration price', value: (e) => e.register.sell },
      { key: 'cost', label: 'Cost', value: (e) => e.register.cost },
      { key: 'margin', label: 'Registration margin', value: (e) => e.register.marginBps, dir: 'asc' },
      { key: 'renew', label: 'Renewal margin', value: (e) => e.renew.marginBps, dir: 'asc' },
      { key: 'profit', label: 'Profit per sale', value: (e) => e.register.profit },
    ],
    columns: [
      { label: 'Extension', value: (e) => e.tld }, { label: 'Category', value: (e) => e.rate.category }, { label: 'Mode', value: (e) => e.row.mode }, { label: 'On sale', value: (e) => e.row.enabled },
      ...KINDS.flatMap(([k, l]) => [
        { label: `${l} cost INR`, value: (e: ExtensionEconomics) => e[k].cost / 100 },
        { label: `${l} price INR`, value: (e: ExtensionEconomics) => e[k].sell / 100 },
        { label: `${l} profit INR`, value: (e: ExtensionEconomics) => e[k].profit / 100 },
        { label: `${l} margin %`, value: (e: ExtensionEconomics) => (e[k].marginBps == null ? '' : e[k].marginBps! / 100) },
      ]),
    ],
  });
  const toolbar = (
    <DeskToolbar desk={desk} query={q} onQuery={setQ} placeholder="Search extensions" status={status} onStatus={setStatus} statusLabel="All extensions"
      statuses={[['on', 'On sale'], ['off', 'Hidden'], ['promo', 'Promotions'], ['nocost', 'No cost synced'], ['low', 'Margin under 15%'], ['floor', 'Raised to floor']].map(([value, label]) => ({ value, label }))}
      presets={[{ label: 'All' }, { label: 'On sale', status: 'on' }, { label: 'Low margin', status: 'low' }, { label: 'No cost', status: 'nocost' }, { label: 'Promotions', status: 'promo' }]} />
  );
  return { desk, toolbar };
}

export function RateCells({ e }: { e: ExtensionEconomics }) {
  return (
    <>
      {KINDS.map(([k]) => (
        <td key={k} className="px-3 py-2 align-top">
          <PriceCell line={e[k]} />
          {k === 'register' && e.rate.promoEndsAt ? <p className="text-[10.5px] text-sky-500">Promo · was {formatPaise(e.rate.listRegisterPaise)} · ends {new Date(e.rate.promoEndsAt).toLocaleDateString('en-IN')}</p> : null}
        </td>
      ))}
      <td className="px-3 py-2 align-top text-[12px] tabular-nums">{e.renewalJumpBps > 0 ? `+${bpsLabel(e.renewalJumpBps)}` : bpsLabel(e.renewalJumpBps)}<span className="block text-[10.5px] text-muted-foreground">{e.row.minYears}–{e.row.maxYears}y</span></td>
    </>
  );
}

export function RatePreview({ e }: { e: ExtensionEconomics }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-[12.5px]">
        <thead className="bg-muted/40 text-[11px] text-muted-foreground"><tr>{['', 'Registrar cost', 'Configured', 'Minimum allowed', 'Customer pays', 'Profit', 'Margin', 'Markup'].map((h) => <th key={h} className="px-2.5 py-1.5 text-left font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-border/60">
          {KINDS.map(([k, l]) => {
            const x = e[k];
            return (
              <tr key={k} className="tabular-nums">
                <td className="px-2.5 py-1.5 font-medium">{l}</td>
                <td className="px-2.5 py-1.5">{x.cost ? formatPaise(x.cost) : '—'}</td>
                <td className="px-2.5 py-1.5">{formatPaise(x.configured)}</td>
                <td className="px-2.5 py-1.5 text-muted-foreground">{x.floor ? formatPaise(x.floor) : '—'}</td>
                <td className="px-2.5 py-1.5 font-semibold">{formatPaise(x.sell)}{x.floored ? <span className="ml-1 text-[10px] font-normal text-amber-500">raised</span> : null}</td>
                <td className="px-2.5 py-1.5">{x.cost ? formatPaise(x.profit) : '—'}</td>
                <td className="px-2.5 py-1.5"><Margin bps={x.marginBps} /></td>
                <td className="px-2.5 py-1.5 text-muted-foreground">{bpsLabel(x.markupBps)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export type PriceHistoryRow = { id: string; scope: string; summary: string; created_at: string; actor?: string; changes?: Record<string, unknown> };

function fmt(key: string, v: unknown): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'number' && /paise$/i.test(key)) return formatPaise(v);
  if (typeof v === 'number' && /bps$/i.test(key)) return bpsLabel(v);
  if (typeof v === 'boolean') return v ? 'On' : 'Off';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function Changes({ changes }: { changes: Record<string, unknown> }) {
  return (
    <ul className="mt-1 space-y-0.5 pl-4 text-[11.5px] text-muted-foreground">
      {Object.entries(changes).map(([k, v]) => Array.isArray(v) && v.length === 2 ? (
        <li key={k} className="break-words"><span className="text-foreground">{fieldLabel(k.replace(/Bps$/, ''))}</span>: {fmt(k, v[0])} → {fmt(k, v[1])}</li>
      ) : v && typeof v === 'object' ? <li key={k}><span className="font-medium text-foreground">{k}</span><Changes changes={v as Record<string, unknown>} /></li> : null)}
    </ul>
  );
}

export function PriceHistory({ rows }: { rows: PriceHistoryRow[] }) {
  const desk = useAutoDesk(rows, 'domain-price-history', { local: true, search: true });
  return (
    <div className="space-y-3">
      <AutoToolbar desk={desk} placeholder="Search pricing changes" />
      <div className="divide-y divide-border/60 rounded-xl border border-border">
        {desk.visible.map((row) => {
          const n = Object.keys(row.changes || {}).length;
          return (
            <details key={row.id} className="px-3 py-2 text-[12.5px]">
              <summary className={n ? 'cursor-pointer' : 'list-none'}>
                <span className="text-[11.5px] text-muted-foreground">{new Date(row.created_at).toLocaleString('en-IN')}{row.actor ? ` · ${row.actor}` : ''}</span> · {row.summary}
                {n ? <span className="ml-1 text-[11px] text-primary">{n} change{n > 1 ? 's' : ''}</span> : null}
              </summary>
              {n ? <Changes changes={row.changes!} /> : null}
            </details>
          );
        })}
        {!desk.visible.length ? <p className="p-6 text-center text-[12.5px] text-muted-foreground">No pricing changes match.</p> : null}
        <DeskPager desk={desk} />
      </div>
    </div>
  );
}
