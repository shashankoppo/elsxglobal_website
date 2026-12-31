'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { canAccessAdminPath, filterAdminNav } from '@/lib/admin/access';
import { readAdminVisits } from '@/lib/admin/nav-memory';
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
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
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
    if (!q) {
      const recents = readAdminVisits()
        .filter((visit) => canAccessAdminPath(role, visit.href))
        .map((visit) => ({ href: visit.href, label: `Recent · ${visit.label}`, hint: visit.href }));
      const seen = new Set(recents.map((item) => item.href));
      return [...recents, ...all.filter((item) => !seen.has(item.href))].slice(0, 16);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return all.filter((item) => {
      const hay = `${item.label} ${item.hint} ${item.href}`.toLowerCase();
      return tokens.every((token) => hay.includes(token));
    }).slice(0, 20);
  }, [query, role]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActive(0);
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  const go = (href: string) => {
    router.push(href);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/40 admin-overlay" onClick={onClose}>
      <div className="mx-auto mt-24 w-full max-w-xl rounded-xl border border-border bg-background shadow-2xl admin-palette" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Jump to a desk or action"
          className="w-full border-b border-border bg-transparent px-4 py-3 text-sm outline-none"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              onClose();
            }
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((value) => Math.min(value + 1, Math.max(items.length - 1, 0)));
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((value) => Math.max(value - 1, 0));
            }
            if (event.key === 'Enter' && items[active]) {
              event.preventDefault();
              go(items[active].href);
            }
          }}
        />
        <ul className="max-h-80 overflow-y-auto p-2">
          {items.map((item, index) => (
            <li key={item.href + item.label}>
              <button
                type="button"
                className={`w-full rounded-md px-3 py-2 text-left hover:bg-muted/50 ${index === active ? 'bg-muted/50' : ''}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => go(item.href)}
              >
                <div className="text-sm">{item.label}</div>
                <div className="text-[11px] text-muted-foreground">{item.hint}</div>
              </button>
            </li>
          ))}
          {!items.length ? <li className="px-3 py-4 text-sm text-muted-foreground">No matching desk or action.</li> : null}
        </ul>
        <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          Enter opens the selected desk. Every staff desk stays searchable here.
        </p>
      </div>
    </div>
  );
}
