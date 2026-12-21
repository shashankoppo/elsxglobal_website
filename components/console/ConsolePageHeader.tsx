import Link from 'next/link';
import { cn } from '@/lib/utils';

export type ConsoleBreadcrumb = { href?: string; label: string };

export type ConsoleMetric = {
  label: string;
  value: string | number;
  tone?: 'default' | 'good' | 'warn' | 'bad' | 'signal';
};

/**
 * Hyperscaler-style page chrome for portal/admin management surfaces.
 * One title, one subtitle, optional breadcrumbs/actions/metrics — no hero theater.
 */
export function ConsolePageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  metrics,
  className,
}: {
  title: string;
  description?: string;
  breadcrumbs?: ConsoleBreadcrumb[];
  actions?: React.ReactNode;
  metrics?: ConsoleMetric[];
  className?: string;
}) {
  return (
    <div className={cn('console-page space-y-4', className)}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[11px] text-text-muted-v4">
          {breadcrumbs.map((b, i) => (
            <span key={`${b.label}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <span className="opacity-50">/</span>}
              {b.href ? (
                <Link href={b.href} className="text-signal hover:underline underline-offset-2">
                  {b.label}
                </Link>
              ) : (
                <span className="text-text-secondary-v4">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : null}

      <header className="console-header !mb-0 !pb-0 !border-0">
        <div className="min-w-0">
          <h1>{title}</h1>
          {description ? <p>{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
      </header>

      {metrics && metrics.length > 0 ? (
        <div className="console-metrics">
          {metrics.map((m) => (
            <div key={m.label} className="console-metric">
              <p className="label">{m.label}</p>
              <p
                className={cn(
                  'value',
                  m.tone === 'good' && 'text-good',
                  m.tone === 'warn' && 'text-warn',
                  m.tone === 'bad' && 'text-bad',
                  m.tone === 'signal' && 'text-signal'
                )}
              >
                {m.value}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="v4-gradient-line" aria-hidden />
    </div>
  );
}

export function ConsoleChip({
  children,
  tone = 'default',
  className,
}: {
  children: React.ReactNode;
  tone?: 'default' | 'good' | 'warn' | 'bad' | 'signal';
  className?: string;
}) {
  return (
    <span className={cn('console-chip', className)} data-tone={tone === 'default' ? undefined : tone}>
      {children}
    </span>
  );
}
