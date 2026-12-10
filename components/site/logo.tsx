import { cn } from '@/lib/utils'
import { BRAND_LOGO } from '@/components/ui/logo'

/**
 * ELSxGlobal mark — public /logo.svg so the asset URL is copyable.
 */
export function Logo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={BRAND_LOGO.mark}
      alt="ELSxGlobal"
      width={48}
      height={32}
      className={cn('h-8 w-auto shrink-0', className)}
      draggable={false}
    />
  )
}
