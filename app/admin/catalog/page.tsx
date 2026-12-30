'use client';

import Link from 'next/link';
import { catalogAdminDesks, staffCatalogBackendCopy } from '@/lib/admin/catalogDesk';
import { useAdmin } from '../layout-client';

export default function AdminCatalogIndexPage() {
  const context = useAdmin();
  if (!context) return null;
  const desks = catalogAdminDesks();
  const honesty = staffCatalogBackendCopy('Catalog');
  const groups = [...new Set(desks.map((desk) => desk.groupLabel))];

  return (
    <div className="space-y-6">
      <div className="console-header">
        <div>
          <h1>Catalog desks</h1>
          <p className="text-[13px] text-muted-foreground mt-1">{honesty.detail}</p>
        </div>
      </div>
      {groups.map((group) => (
        <section key={group} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{group}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {desks.filter((desk) => desk.groupLabel === group).map((desk) => (
              <Link key={desk.kind} href={desk.href} className="rounded-lg border border-border p-4 hover:border-signal block">
                <div className="font-medium">{desk.label}</div>
                <p className="mt-1 text-xs text-muted-foreground">{desk.summary}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
