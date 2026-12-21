'use client';

import Link from 'next/link';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

export function ConsoleStatStrip({
  items,
  className,
}: {
  items: Array<{ label: string; value: string | number; tone?: 'good' | 'warn' | 'bad' | 'signal' }>;
  className?: string;
}) {
  return (
    <div className={cn('console-stat-strip', className)}>
      {items.map((item) => (
        <div key={item.label} className="stat">
          <span className="label">{item.label}</span>
          <span
            className={cn(
              'value',
              item.tone === 'good' && 'text-good',
              item.tone === 'warn' && 'text-warn',
              item.tone === 'bad' && 'text-bad',
              item.tone === 'signal' && 'text-signal'
            )}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ConsoleTabs({
  items,
  className,
}: {
  items: Array<{ href?: string; label: string; active?: boolean; onClick?: () => void }>;
  className?: string;
}) {
  return (
    <div className={cn('console-tabs', className)} role="tablist">
      {items.map((item) =>
        item.href ? (
          <Link
            key={item.label}
            href={item.href}
            role="tab"
            aria-selected={item.active}
            data-active={item.active || undefined}
            className="console-tab"
          >
            {item.label}
          </Link>
        ) : (
          <button
            key={item.label}
            type="button"
            role="tab"
            aria-selected={item.active}
            data-active={item.active || undefined}
            className="console-tab"
            onClick={item.onClick}
          >
            {item.label}
          </button>
        )
      )}
    </div>
  );
}

export function ConsoleToolbar({
  children,
  search,
  onSearchChange,
  searchPlaceholder = 'Filter…',
  className,
}: {
  children?: React.ReactNode;
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  className?: string;
}) {
  return (
    <div className={cn('console-toolbar', className)}>
      {typeof search === 'string' && onSearchChange ? (
        <label className="console-search">
          <Search aria-hidden />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
        </label>
      ) : null}
      {children}
    </div>
  );
}

export function ConsoleEmpty({
  title,
  hint,
  action,
  className,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('console-empty', className)}>
      <p className="title">{title}</p>
      {hint ? <p className="hint">{hint}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ConsoleBtn({
  children,
  variant = 'default',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'danger';
}) {
  return (
    <button
      type="button"
      className={cn('console-btn', className)}
      data-variant={variant === 'default' ? undefined : variant}
      {...props}
    >
      {children}
    </button>
  );
}
