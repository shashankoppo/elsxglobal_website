'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { canAccessAdminPath, filterAdminNav } from '@/lib/admin/access';
import type { AdminRole } from '@/lib/billing/adminPrivilege';

export function AdminCommandPalette({
  open,
  onClose,
  role = 'none',
}: {
  open: boolean;
  onClose: () => void;
  role?: AdminRole;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const items = useMemo(() => {
    const desks = filterAdminNav(role).flatMap((section) =>
      section.items.map((item) => ({ href: item.href, label: `${section.title} · ${item.label}`, hint: item.manages }))
    );
    const actions = [
      { href: '/admin/allocations/', label: 'Action · Grant allocation', hint: 'Master resource grant' },
      { href: '/admin/staff/', label: 'Action · Assign staff role', hint: 'Master role assignment' },
      { href: '/admin/quotes/', label: 'Action · Create quote', hint: 'Sales quote desk' },
      { href: '/admin/automation/', label: 'Action · Automation rules', hint: 'Event driven actions' },
    ].filter((item) => canAccessAdminPath(role, item.href));
    const all = [...desks, ...actions];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 20);
    return all.filter((item) => `${item.label} ${item.hint}`.toLowerCase().includes(q)).slice(0, 20);
  }, [query, role]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] bg-black/40 admin-overlay" onClick={onClose}>
      <div className="mx-auto mt-24 w-full max-w-xl rounded-xl border border-border bg-background shadow-2xl admin-palette" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Jump to a desk or action"
          className="w-full border-b border-border bg-transparent px-4 py-3 text-sm outline-none"
        />
        <ul className="max-h-80 overflow-y-auto p-2">
          {items.map((item) => (
            <li key={item.href + item.label}>
              <button
                type="button"
                className="w-full rounded-md px-3 py-2 text-left hover:bg-muted/50"
                onClick={() => {
                  router.push(item.href);
                  onClose();
                }}
              >
                <div className="text-sm">{item.label}</div>
                <div className="text-[11px] text-muted-foreground">{item.hint}</div>
              </button>
            </li>
          ))}
          {!items.length ? <li className="px-3 py-4 text-sm text-muted-foreground">No matching desk or action.</li> : null}
        </ul>
      </div>
    </div>
  );
}
