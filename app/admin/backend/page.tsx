'use client';

import Link from 'next/link';
import { ADMIN_NAV } from '@/lib/admin/nav';
import { filterAdminNav } from '@/lib/admin/access';
import { useAdmin } from '../layout-client';
import type { AdminRole } from '@/lib/billing/adminPrivilege';

export default function BackendDeskPage() {
  const context = useAdmin();
  const role = (context?.admin?.role || 'none') as AdminRole;
  const groups = filterAdminNav(role, ADMIN_NAV);

  return (
    <div className="space-y-8">
      <div className="console-header">
        <div>
          <h1>Backend</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Operating areas available to your staff role. Open a module to change live records. Email passwords and the console URL are under Email and API when your role can open that desk.
          </p>
        </div>
      </div>
      {groups.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {group.items.map((mod) => (
              <Link key={mod.href} href={mod.href} className="rounded-lg border border-border p-4 hover:border-signal block">
                <div className="font-medium">{mod.label}</div>
                <p className="text-xs text-muted-foreground mt-1">{mod.manages}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
