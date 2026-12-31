'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { searchPortalNav, type PortalNavFilterOptions } from '@/lib/portal/nav';
import type { PortalVisit } from '@/lib/portal/nav-memory';

type Hit = { href: string; label: string };

export function PortalCommandPalette({
  open,
  onClose,
  enabledApps,
  options,
  recents,
  pins,
}: {
  open: boolean;
  onClose: () => void;
  enabledApps: Set<string> | null;
  options: PortalNavFilterOptions;
  recents: PortalVisit[];
  pins: Array<{ href: string; label: string }>;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const hits: Hit[] = useMemo(() => {
    const q = query.trim();
    if (q) return searchPortalNav(q, enabledApps, options).map((item) => ({ href: item.href, label: item.label }));
    const seen = new Set<string>();
    const out: Hit[] = [];
    for (const item of [...pins, ...recents]) {
      if (seen.has(item.href)) continue;
      seen.add(item.href);
      out.push({ href: item.href, label: item.label });
    }
    return out.slice(0, 12);
  }, [query, enabledApps, options, pins, recents]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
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
    <div className="portal-palette-backdrop" role="presentation" onClick={onClose}>
      <div
        className="portal-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search portal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="portal-palette-search">
          <Search className="h-4 w-4 text-text-muted-v4" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search desks, pages, and settings"
            aria-label="Search desks, pages, and settings"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((value) => Math.min(value + 1, Math.max(hits.length - 1, 0)));
              }
              if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((value) => Math.max(value - 1, 0));
              }
              if (event.key === 'Enter' && hits[active]) {
                event.preventDefault();
                go(hits[active].href);
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="portal-palette-list" role="listbox">
          {hits.length === 0 ? (
            <p className="portal-palette-empty">
              {query.trim() ? 'No matching desk. Try a product or page name.' : 'Pinned and recent desks appear here. Type to search every page.'}
            </p>
          ) : (
            hits.map((hit, index) => (
              <button
                key={hit.href}
                type="button"
                role="option"
                aria-selected={index === active}
                data-active={index === active || undefined}
                className="portal-palette-hit"
                onMouseEnter={() => setActive(index)}
                onClick={() => go(hit.href)}
              >
                <span>{hit.label}</span>
                <span className="portal-palette-href">{hit.href}</span>
              </button>
            ))
          )}
        </div>
        <p className="portal-palette-foot">Enter opens the selected page. Ctrl or Cmd + K opens this search from any desk.</p>
      </div>
    </div>
  );
}
