'use client';

import type { Bucket, DomainAnalytics } from '@/lib/domains/analytics';
import { operationLabel } from '@/lib/domains/analytics';
import { formatPaise } from '@/lib/i18n/format';

const card = 'rounded-2xl border border-hairline p-5 min-w-0';

const LIFECYCLE_LABEL: Record<string, string> = {
  active: 'Active', expiring_soon: 'Expiring soon', expired: 'Expired', renew_failed: 'Renewal failed',
  pending_registration: 'Registering', transfer_pending: 'Transfer pending', unconfirmed: 'Needs sync',
};

export function downloadText(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function Bars({ title, rows, money = false, label = (k: string) => k, onPick }: { title: string; rows: Bucket[]; money?: boolean; label?: (k: string) => string; onPick?: (k: string) => void }) {
  const peak = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className={card}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? <p className="mt-3 text-sm text-text-muted-v4">No data yet.</p> : (
        <ul className="mt-3 space-y-2.5">
          {rows.slice(0, 8).map((r) => (
            <li key={r.key}>
              <button type="button" disabled={!onPick} onClick={() => onPick?.(r.key)} className="block w-full text-left disabled:cursor-default">
                <span className="flex justify-between gap-2 text-xs">
                  <span className="truncate text-text-primary-v4">{label(r.key)}</span>
                  <span className="shrink-0 text-text-muted-v4">{r.count}{money && r.paise ? ` · ${formatPaise(r.paise)}` : ''}</span>
                </span>
                <span className="mt-1 block h-1.5 rounded-full bg-ink-surface-2">
                  <span className="block h-1.5 rounded-full bg-signal" style={{ width: `${r.count ? Math.max(3, (r.count / peak) * 100) : 0}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Meter({ label, value, total }: { label: string; value: number; total: number }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  const tone = pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div>
      <div className="flex justify-between text-xs"><span>{label}</span><span className="text-text-muted-v4">{value}/{total} · {pct}%</span></div>
      <div className="mt-1 h-2 rounded-full bg-ink-surface-2"><div className={`h-2 rounded-full ${tone}`} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function DomainAnalyticsView({ data, onFilter }: { data: DomainAnalytics; onFilter?: (kind: 'status' | 'tag' | 'tld', value: string) => void }) {
  const growthPeak = Math.max(1, ...data.growth.map((g) => g.total));
  const actPeak = Math.max(1, ...data.activity.map((a) => a.ok + a.failed));
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section className={`${card} space-y-3`}>
          <h3 className="text-sm font-semibold">Protection coverage</h3>
          <Meter label="Transfer lock" value={data.security.locked} total={data.security.known} />
          <Meter label="WHOIS privacy" value={data.security.private} total={data.security.known} />
          <Meter label="Renewal billing" value={data.security.autoRenew} total={data.total} />
          <Meter label="Synced in last 2 days" value={data.sync.fresh} total={data.total} />
        </section>
        <Bars title="Status" rows={data.lifecycle} label={(k) => LIFECYCLE_LABEL[k] || k} onPick={onFilter ? (k) => onFilter('status', k) : undefined} />
        <Bars title="Upcoming expiries" rows={data.expiry.filter((r) => r.count)} money />
        <Bars title="Extensions" rows={data.extensions} money onPick={onFilter ? (k) => onFilter('tld', k) : undefined} />
        <Bars title="DNS providers" rows={data.nameservers} />
        {data.tags.length ? <Bars title="Tags" rows={data.tags} money onPick={onFilter ? (k) => onFilter('tag', k) : undefined} /> : <Bars title="Changes by source" rows={data.actors} />}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h3 className="text-sm font-semibold">Portfolio growth</h3>
          <div className="mt-4 flex h-28 items-end gap-1" role="img" aria-label="Domains held over the last 12 months">
            {data.growth.map((g) => (
              <div key={g.month} title={`${g.month}: ${g.total} domains, ${g.added} added`} className="flex-1 rounded-t bg-signal/70" style={{ height: `${Math.max(3, (g.total / growthPeak) * 100)}%` }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-text-muted-v4"><span>{data.growth[0]?.month}</span><span>{data.growth[11]?.month}</span></div>
        </section>
        <section className={card}>
          <div className="flex justify-between gap-2">
            <h3 className="text-sm font-semibold">Activity, last 30 days</h3>
            {data.successRate != null ? <span className="text-xs text-text-muted-v4">{data.successRate}% succeeded</span> : null}
          </div>
          <div className="mt-4 flex h-28 items-end gap-0.5" role="img" aria-label="Domain operations per day">
            {data.activity.map((a) => (
              <div key={a.day} title={`${a.day}: ${a.ok} changes, ${a.failed} failed`} className="flex flex-1 flex-col justify-end" style={{ height: '100%' }}>
                {a.failed ? <div className="bg-red-500" style={{ height: `${(a.failed / actPeak) * 100}%` }} /> : null}
                <div className={a.ok ? 'bg-signal/70' : 'bg-ink-surface-2'} style={{ height: a.ok ? `${(a.ok / actPeak) * 100}%` : '2px' }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-text-muted-v4"><span>{data.activity[0]?.day}</span><span>{data.activity[29]?.day}</span></div>
        </section>
      </div>
      {data.operations.length ? (
        <section className={card}>
          <h3 className="text-sm font-semibold">Most common actions</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.operations.slice(0, 9).map((o) => (
              <div key={o.operation} className="flex justify-between rounded-xl bg-ink-surface px-3 py-2 text-xs">
                <span>{operationLabel(o.operation)}</span>
                <span className="text-text-muted-v4">{o.total}{o.failed ? <span className="text-red-500"> · {o.failed} failed</span> : null}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
