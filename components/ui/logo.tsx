import Link from 'next/link'
import { cn } from '@/lib/utils'

/** Public, copyable logo asset URLs (right-click → Copy image address). */
export const BRAND_LOGO = {
  mark: '/logo.svg',
  elsxglobal: '/brand/elsxglobal-logo.svg',
  vaulthost: '/brand/vaulthost-logo.svg',
  favicon: '/favicon.svg',
} as const

/**
 * ELSxGlobal "ƎE" Logo — matches admin panel.
 * Uses a real <img src> so the logo URL is visible/copyable in the browser.
 */
export function LogoMark({ className, active }: { className?: string; active?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={BRAND_LOGO.mark}
      alt="ELSxGlobal"
      width={48}
      height={32}
      className={cn('h-7 w-auto shrink-0', active && 'opacity-100', className)}
      draggable={false}
    />
  )
}

export function Logo({
  className,
  showCaption = true,
  href = false,
}: {
  className?: string
  showCaption?: boolean
  /** When set, wraps logo in an anchor users can open / copy. */
  href?: string | false
}) {
  const inner = (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark className="h-7 w-auto" />
      <span className="flex flex-col">
        <span className="flex items-baseline text-current">
          <span className="font-display font-semibold text-sm">ELS</span>
          <span className="font-display font-semibold text-sm text-primary">x</span>
          <span className="font-display font-semibold text-sm">Global</span>
        </span>
        {showCaption && (
          <span className="font-mono text-[8px] uppercase tracking-wide mt-0.5 text-muted-foreground">
            by EvolucentSphere
          </span>
        )}
      </span>
    </span>
  )

  if (href === false) return inner
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 shrink-0 v4-focus-ring rounded-chip"
      aria-label="ELSxGlobal home"
      title="ELSxGlobal — home"
    >
      {inner}
    </Link>
  )
}

export function VaultHostLogo({
  className,
  href = false,
}: {
  className?: string
  href?: string | false
}) {
  const inner = (
    <span className={cn('inline-flex items-center gap-2', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_LOGO.vaulthost}
        alt="VaultHost by ELSxGlobal"
        width={140}
        height={32}
        className="h-8 w-auto"
        draggable={false}
      />
    </span>
  )

  if (href === false) return inner
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 shrink-0"
      aria-label="VaultHost home"
      title="VaultHost — home"
    >
      {inner}
    </Link>
  )
}
