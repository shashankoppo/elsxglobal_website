import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ConsoleStatStrip } from '@/components/console/ConsoleKit';

export type ConsoleBreadcrumb = { href?: string; label: string };

export type ConsoleMetric = {
  label: string;
  value: string | number;
  tone?: 'default' | 'good' | 'warn' | 'bad' | 'signal';
};

/**
 * Hyperscaler page chrome — title + actions + optional inline stats.
 * No hero theater, no gradient dividers.
 */
export function ConsolePageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  metrics,
  denseMetrics = true,
  className,
}: {
  title: string;
  description?: string;
  breadcrumbs?: ConsoleBreadcrumb[];
  actions?: React.ReactNode;
  metrics?: ConsoleMetric[];
  /** Prefer AWS-style inline strip over boxed metric grid */
  denseMetrics?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('console-page space-y-3', className)}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[11px] text-text-muted-v4">
          {breadcrumbs.map((b, i) => (
            <span key={`${b.label}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <span className="opacity-40">/</span>}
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

      <header className="console-header !mb-0">
        <div className="min-w-0">
          <h1>{title}</h1>
          {description ? <p>{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
      </header>

      {metrics && metrics.length > 0 ? (
        denseMetrics ? (
          <ConsoleStatStrip
            items={metrics.map((m) => ({
              label: m.label,
              value: m.value,
              tone: m.tone === 'default' ? undefined : m.tone,
            }))}
          />
        ) : (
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
        )
      ) : null}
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
