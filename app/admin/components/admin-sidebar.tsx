'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Globe, LayoutDashboard, LogOut, Search, ShieldCheck, Star } from 'lucide-react';
import type { AdminNavItem, AdminNavSection } from '@/lib/admin/nav';
import { findNavHub, type NavGroup } from '@/lib/admin/navHubs';
import { searchAdminNavItems } from '@/lib/console/product-desks';

type Icon = typeof LayoutDashboard;

const PIN_KEY = 'admin-nav-pins';
const OPEN_KEY = 'admin-nav-open';
const DEFAULT_PINS: string[] = [];

function readList(key: string): string[] | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(key) || 'null');
    return Array.isArray(v) ? v.map(String) : null;
  } catch { return null; }
}
function writeList(key: string, v: string[]) {
  try { window.localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ }
}

export function AdminSidebar({ sections, groups, activeId, icons, badges, onNavigate, admin, onSignOut }: {
  sections: AdminNavSection[];
  groups: NavGroup[];
  activeId: string;
  icons: Record<string, Icon>;
  badges: Record<string, number>;
  onNavigate: () => void;
  admin: { name: string; email: string } | null;
  onSignOut: () => void;
}) {
  const [query, setQuery] = useState('');
  const [pins, setPins] = useState<string[]>(DEFAULT_PINS);
  const [opened, setOpened] = useState<string[]>(['Daily work', 'Customers', 'Commerce']);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    setPins(readList(PIN_KEY) || DEFAULT_PINS);
    setOpened(readList(OPEN_KEY) || ['Daily work', 'Customers', 'Commerce']);
  }, []);

  const byId = useMemo(() => new Map(sections.flatMap((s) => s.items).map((i) => [i.id, i])), [sections]);
  const active = findNavHub(groups, activeId);
  const activeGroup = active?.group.title;
  useEffect(() => {
    if (activeGroup) setOpened((prev) => (prev.includes(activeGroup) ? prev : [...prev, activeGroup]));
  }, [activeGroup]);
  const iconFor = (id: string) => icons[id] || LayoutDashboard;
  const pinned = pins.map((id) => byId.get(id)).filter((x): x is AdminNavItem => Boolean(x));

  const togglePin = (id: string) => {
    const next = pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id].slice(-8);
    setPins(next);
    writeList(PIN_KEY, next);
  };
  const toggleGroup = (title: string) => {
    const next = opened.includes(title) ? opened.filter((t) => t !== title) : [...opened, title];
    setOpened(next);
    writeList(OPEN_KEY, next);
  };
  const go = () => { setQuery(''); setAccountOpen(false); onNavigate(); };

  const row = (key: string, href: string, label: string, Icon: Icon, isActive: boolean, badge: number, pinId: string, title?: string) => {
    const isPinned = pins.includes(pinId);
    return (
      <div key={key} className="group relative">
        <Link href={href} prefetch={false} onClick={go} title={title} data-active={isActive} aria-current={isActive ? 'page' : undefined}
          className={`console-nav-link admin-nav-item !pr-7 ${isActive ? 'active' : ''}`}>
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1 truncate text-left">{label}</span>
          {badge > 0 ? <span className="console-chip" data-tone="signal">{badge > 99 ? '99+' : badge}</span> : null}
        </Link>
        <button type="button" onClick={() => togglePin(pinId)} aria-label={isPinned ? `Unpin ${label}` : `Pin ${label}`} aria-pressed={isPinned}
          className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-text-muted-v4 hover:text-text-primary-v4 focus:opacity-100 ${isPinned ? 'opacity-70' : 'opacity-0 group-hover:opacity-100'}`}>
          <Star className={`h-3 w-3 ${isPinned ? 'fill-current' : ''}`} />
        </button>
      </div>
    );
  };

  const results = query.trim() ? searchAdminNavItems(query, sections).flatMap((s) => s.items) : null;

  return (
    <>
      <div className="console-toolbar shrink-0 px-2 pt-2">
        <label className="console-search">
          <Search aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a desk" aria-label="Filter admin menu"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('');
              if (e.key === 'Enter' && results?.[0]) (document.getElementById(`nav-hit-${results[0].id}`)?.querySelector('a') as HTMLAnchorElement | null)?.click();
            }} />
        </label>
      </div>

      <nav aria-label="Admin" className="admin-scroll flex-1 overflow-y-auto px-1 py-2">
        {results ? (
          results.length ? results.map((item) => (
            <div key={item.id} id={`nav-hit-${item.id}`}>
              {row(item.id, item.href, item.label, iconFor(item.id), item.id === activeId, badges[item.id] || 0, item.id, item.manages)}
            </div>
          )) : <p className="px-2 py-3 text-[11px] text-text-muted-v4">No desks match “{query}”.</p>
        ) : (
          <>
            {pinned.length ? (
              <div className="mb-2">
                <p className="console-section-label">Pinned</p>
                {pinned.map((item) => row(`pin-${item.id}`, item.href, item.label, iconFor(item.id), item.id === activeId, badges[item.id] || 0, item.id, item.manages))}
              </div>
            ) : null}
            {groups.map((group) => {
              const isOpen = opened.includes(group.title);
              const groupBadge = group.hubs.reduce((s, h) => s + h.entries.reduce((n, e) => n + (badges[e.id] || 0), 0), 0);
              return (
                <div key={group.title} className="mb-1">
                  <button type="button" aria-expanded={isOpen} onClick={() => toggleGroup(group.title)}
                    className="console-section-label flex w-full items-center justify-between">
                    <span>{group.title}</span>
                    <span className="flex items-center gap-1.5">
                      {!isOpen && groupBadge > 0 ? <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-label="Needs attention" /> : null}
                      <ChevronDown className={`h-3 w-3 opacity-60 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                    </span>
                  </button>
                  {isOpen ? group.hubs.map((hub) => {
                    const first = hub.entries[0];
                    const isActive = active?.hub.id === hub.id;
                    const badge = hub.entries.reduce((n, e) => n + (badges[e.id] || 0), 0);
                    const label = hub.entries.length === 1 && first.id !== hub.items[0] ? first.label : hub.label;
                    return row(hub.id, first.href, label, iconFor(hub.icon), isActive, badge, first.id, hub.entries.map((e) => e.label).join(' · '));
                  }) : null}
                </div>
              );
            })}
          </>
        )}
      </nav>

      <div className="relative shrink-0 border-t border-hairline p-2">
        {accountOpen ? (
          <div className="mb-1 space-y-0.5">
            <Link href="/admin/access/" onClick={go} className="console-nav-link"><ShieldCheck className="h-3.5 w-3.5" />My access</Link>
            <Link href="/" className="console-nav-link"><Globe className="h-3.5 w-3.5" />View site</Link>
            <button type="button" onClick={onSignOut} className="console-nav-link w-full hover:!bg-bad/10 hover:!text-bad"><LogOut className="h-3.5 w-3.5" />Sign out</button>
          </div>
        ) : null}
        <button type="button" aria-expanded={accountOpen} onClick={() => setAccountOpen(!accountOpen)}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/40">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-panel bg-signal/20 text-xs font-semibold text-signal">
            {admin?.email?.charAt(0).toUpperCase() || 'A'}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium text-text-primary-v4">{admin?.email}</span>
            <span className="block truncate text-[10px] text-text-muted-v4">{admin?.name}</span>
          </span>
          <ChevronDown className={`h-3.5 w-3.5 text-text-muted-v4 ${accountOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>
    </>
  );
}

export function HubTabs({ groups, activeId, badges, onNavigate }: {
  groups: NavGroup[]; activeId: string; badges: Record<string, number>; onNavigate: () => void;
}) {
  const hit = findNavHub(groups, activeId);
  if (!hit || hit.hub.entries.length < 2) return null;
  return (
    <nav aria-label={`${hit.hub.label} sections`} className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
      {hit.hub.entries.map((e) => {
        const on = e.id === activeId;
        return (
          <Link key={e.id} href={e.href} prefetch={false} onClick={onNavigate} aria-current={on ? 'page' : undefined} title={e.manages}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[12.5px] font-medium ${on ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
            {e.label}
            {badges[e.id] ? <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums">{badges[e.id]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
