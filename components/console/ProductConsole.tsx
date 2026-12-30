'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader, type ConsoleMetric } from '@/components/console/ConsolePageHeader';
import { ConsoleDisclosure, ConsoleTabs } from '@/components/console/ConsoleKit';
import { CATALOG_SERVICES } from '@/lib/portal/service-catalog';
import { LicenseStrip, type LicenseStripModel } from '@/components/console/LicenseStrip';
import { getProductDesk, type ProductDeskId } from '@/lib/console/product-desks';

export function ProductConsole({
  deskId,
  metrics,
  actions,
  license,
  children,
}: {
  deskId: ProductDeskId;
  metrics?: ConsoleMetric[];
  actions?: ReactNode;
  license?: LicenseStripModel | null;
  children: ReactNode;
}) {
  const pathname = usePathname() || '';
  const desk = getProductDesk(deskId);
  if (!desk) return <>{children}</>;
  const leafNavCovers = CATALOG_SERVICES.some((service) => service.existingDesk && service.href === desk.portalHref);
  const tabs = (
    <ConsoleTabs
      items={desk.tabs.map((tab) => ({
        href: tab.href,
        label: tab.label,
        active: pathname === tab.href || pathname.startsWith(`${tab.href}/`),
      }))}
    />
  );

  return (
    <div className="space-y-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted-v4">{desk.kicker}</p>
      <ConsolePageHeader
        title={desk.name}
        description={desk.summary}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: desk.portalHref, label: desk.name },
        ]}
        actions={actions}
        metrics={metrics}
      />
      {leafNavCovers ? <ConsoleDisclosure title="Product links">{tabs}</ConsoleDisclosure> : tabs}
      {license !== undefined ? <LicenseStrip license={license} /> : null}
      {children}
    </div>
  );
}

export function AdminProductHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <ConsolePageHeader
      title={title}
      description={description}
      breadcrumbs={[
        { href: '/admin/overview/', label: 'Admin' },
        { label: title },
      ]}
    />
  );
}

export function ProductDeskLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-signal hover:underline underline-offset-2">
      {children}
    </Link>
  );
}
