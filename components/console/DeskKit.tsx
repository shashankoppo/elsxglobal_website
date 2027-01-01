'use client';

import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const deskInput =
  'mt-1 w-full rounded-lg border border-hairline bg-ink-surface-2 px-3 py-2 text-xs text-text-primary-v4 outline-none focus:border-signal';

export function DeskPanel({
  title,
  hint,
  actions,
  children,
  className,
}: {
  title?: string;
  hint?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-xl border border-hairline bg-ink-surface', className)}>
      {title ? (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-text-primary-v4">{title}</h2>
            {hint ? <p className="mt-0.5 text-[11px] text-text-muted-v4">{hint}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function DeskField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-text-primary-v4">
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-text-muted-v4">{hint}</span> : null}
    </label>
  );
}

export function DeskNotice({ tone, children }: { tone: 'error' | 'ok' | 'warn'; children: React.ReactNode }) {
  const cls =
    tone === 'error'
      ? 'border-red-600/40 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
      : tone === 'ok'
        ? 'border-green-700/40 bg-green-50 text-green-900 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-300'
        : 'border-amber-700/40 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-xl border px-4 py-3 text-xs', cls)}>
      {children}
    </div>
  );
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="console-btn"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {done ? 'Copied' : label}
    </button>
  );
}

export function DeskCode({ value, label }: { value: string; label?: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-text-primary-v4">{label || ''}</p>
        <CopyButton value={value} />
      </div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-hairline bg-ink-surface-2 p-3 font-mono text-[11px] text-text-primary-v4">
        {value}
      </pre>
    </div>
  );
}

export function DeskModal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className={cn('max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-hairline bg-ink-surface p-5', wide ? 'max-w-2xl' : 'max-w-md')}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-text-primary-v4">{title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="text-text-muted-v4 hover:text-text-primary-v4">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function deskError(json: unknown, fallback: string): string {
  const body = (json || {}) as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
