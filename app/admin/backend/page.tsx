'use client';

import Link from 'next/link';
import { ADMIN_MODULES } from '@/lib/admin/modules';

export default function BackendDeskPage() {
  return (
    <div className="p-6 space-y-8 max-w-6xl">
      <div>
        <h1 className="text-2xl font-semibold">Backend</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Every operating area of this platform. Open a module to change live records. Email passwords and the console URL are under Email and API. Signup mail still needs the same SMTP values on the auth service in Coolify.
        </p>
      </div>
      {ADMIN_MODULES.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {group.modules.map((mod) => (
              <Link key={mod.href} href={mod.href} className="rounded-xl border border-border p-4 hover:border-signal block">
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
