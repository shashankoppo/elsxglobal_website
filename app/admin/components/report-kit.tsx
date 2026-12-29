'use client';

import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { btn, ctl } from './desk-kit';
import { REPORT_RANGES, type ReportRangeKey } from '@/lib/admin/reportRange';

export type RangeValue = { range: ReportRangeKey; from: string; to: string };

export function RangePicker({ value, onChange }: { value: RangeValue; onChange: (v: RangeValue) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Date range" className={ctl} value={value.range} onChange={(e) => {
        const range = e.target.value as ReportRangeKey;
        if (range === 'custom' && !value.from) {
          const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
          onChange({ range, from: day(29), to: day(0) });
        } else onChange({ ...value, range });
      }}>
        {REPORT_RANGES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
      </select>
      {value.range === 'custom' ? (
        <>
          <input type="date" aria-label="From date" className={ctl} value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
          <span className="text-xs text-muted-foreground">to</span>
          <input type="date" aria-label="To date" className={ctl} value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
        </>
      ) : null}
    </div>
  );
}

export function bucketLabel(t: string, grain: string) {
  const d = new Date(`${t}:00`);
  if (Number.isNaN(d.getTime())) return t;
  if (grain === 'hour') return d.toLocaleTimeString('en-IN', { hour: 'numeric' });
  if (grain === 'month') return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function BarChart({ points, grain, format = (n) => n.toLocaleString('en-IN'), height = 180 }: {
  points: Array<{ t: string; value: number; part?: number }>;
  grain: string;
  format?: (n: number) => string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((p) => p.value));
  if (!points.length || max === 0) return <div className="flex items-center justify-center text-[12.5px] text-muted-foreground" style={{ height }}>No activity in this period.</div>;
  const shown = hover != null ? points[hover] : null;
  const step = Math.max(1, Math.ceil(points.length / 8));
  return (
    <div>
      <div className="mb-1 flex h-5 justify-between text-[11.5px] text-muted-foreground">
        <span>{shown ? `${bucketLabel(shown.t, grain)}: ${format(shown.value)}${shown.part ? ` · ${format(shown.part)} failed` : ''}` : `Peak ${format(max)}`}</span>
      </div>
      <div className="flex items-end gap-px border-b border-border" style={{ height }} onMouseLeave={() => setHover(null)} role="img" aria-label="Trend chart">
        {points.map((p, i) => (
          <div key={p.t} className="flex h-full min-w-0 flex-1 items-end" onMouseEnter={() => setHover(i)} title={`${bucketLabel(p.t, grain)}: ${format(p.value)}`}>
            <div className={`relative w-full rounded-t-sm ${hover === i ? 'bg-primary' : 'bg-primary/70'}`} style={{ height: p.value ? `${Math.max(2, (p.value / max) * 100)}%` : 0 }}>
              {p.part ? <div className="absolute inset-x-0 bottom-0 bg-red-500" style={{ height: `${(p.part / p.value) * 100}%` }} /> : null}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-muted-foreground">
        {points.filter((_, i) => i % step === 0).map((p) => <span key={p.t}>{bucketLabel(p.t, grain)}</span>)}
      </div>
    </div>
  );
}

export function ServerPager({ total, offset, size, onOffset, onSize }: { total: number; offset: number; size: number; onOffset: (n: number) => void; onSize: (n: number) => void }) {
  if (!total) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 px-3 py-2 text-[12px] text-muted-foreground">
      <span className="tabular-nums">{offset + 1}–{Math.min(total, offset + size)} of {total.toLocaleString('en-IN')}</span>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5">Rows
          <select value={size} onChange={(e) => onSize(Number(e.target.value))} className={`${ctl} h-7`}>{[25, 50, 100, 250].map((s) => <option key={s} value={s}>{s}</option>)}</select>
        </label>
        <button type="button" className={`${btn} h-7 px-1.5`} aria-label="Previous page" disabled={offset <= 0} onClick={() => onOffset(Math.max(0, offset - size))}><ChevronLeft className="h-3.5 w-3.5" /></button>
        <span className="tabular-nums">{Math.floor(offset / size) + 1} / {Math.ceil(total / size)}</span>
        <button type="button" className={`${btn} h-7 px-1.5`} aria-label="Next page" disabled={offset + size >= total} onClick={() => onOffset(offset + size)}><ChevronRight className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

export function Panel({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-border bg-card p-4 ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13.5px] font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, change, invert }: { label: string; value: ReactNode; hint?: ReactNode; change?: number | null; invert?: boolean }) {
  const good = change != null && (invert ? change < 0 : change > 0);
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3.5">
      <p className="truncate text-[11.5px] text-muted-foreground">{label}</p>
      <p className="mt-1 text-[19px] font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[11px] text-muted-foreground">
        {change != null ? <span className={change === 0 ? '' : good ? 'text-emerald-500' : 'text-red-500'}>{change > 0 ? '+' : ''}{change}%</span> : null}
        {hint}
      </p>
    </div>
  );
}
