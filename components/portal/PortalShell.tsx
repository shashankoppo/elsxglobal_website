'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader, type ConsoleBreadcrumb, type ConsoleMetric } from '@/components/console/ConsolePageHeader';

export type PortalPersona = 'customer' | 'partner' | 'reseller' | 'investor';

const PERSONAS: Array<{ id: PortalPersona; label: string; href: string }> = [
  { id: 'customer', label: 'Customer', href: '/portal' },
  { id: 'partner', label: 'Partner', href: '/portal/partners' },
  { id: 'reseller', label: 'Reseller', href: '/portal/reseller' },
  { id: 'investor', label: 'Deal rooms', href: '/portal/deal-room' },
];

export function detectPersona(pathname: string): PortalPersona {
  if (pathname.startsWith('/portal/reseller')) return 'reseller';
  if (pathname.startsWith('/portal/partners')) return 'partner';
  if (
    pathname.startsWith('/portal/deal-room') ||
    pathname.startsWith('/portal/data-room')
  ) {
    return 'investor';
  }
  return 'customer';
}

/**
 * Portal management layer wrapper — persona switcher + optional console page header.
 */
export function PortalShell({
  children,
  breadcrumbs,
  title,
  description,
  actions,
  metrics,
}: {
  children: React.ReactNode;
  breadcrumbs?: ConsoleBreadcrumb[];
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  metrics?: ConsoleMetric[];
}) {
  const pathname = usePathname() || '/portal';
  const active = detectPersona(pathname);

  return (
    <div className="console-page space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {PERSONAS.map((p) => (
          <Link
            key={p.id}
            href={p.href}
            className="console-chip"
            data-tone={active === p.id ? 'signal' : undefined}
          >
            {p.label}
          </Link>
        ))}
        <Link
          href="/portal/manage"
          className="console-chip ml-auto hover:border-signal/40"
        >
          Manage apps
        </Link>
      </div>

      {title ? (
        <ConsolePageHeader
          title={title}
          description={description}
          breadcrumbs={breadcrumbs}
          actions={actions}
          metrics={metrics}
        />
      ) : breadcrumbs && breadcrumbs.length > 0 ? (
        <nav className="text-[11px] text-text-muted-v4 flex flex-wrap gap-1">
          {breadcrumbs.map((b, i) => (
            <span key={`${b.label}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <span>/</span>}
              {b.href ? (
                <Link href={b.href} className="text-signal hover:underline">
                  {b.label}
                </Link>
              ) : (
                <span>{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : null}

      {children}
    </div>
  );
}
