'use client'

import { motion, useReducedMotion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  icon: LucideIcon
  className?: string
  /** Subtle loop for brand presence — disabled when user prefers reduced motion */
  pulse?: boolean
  label?: string
}

/**
 * Icon with intentional micro-motion for marketing surfaces.
 * Respects prefers-reduced-motion (static icon).
 */
export function AnimatedIcon({ icon: Icon, className, pulse = true, label }: Props) {
  const reduce = useReducedMotion()

  if (reduce || !pulse) {
    return (
      <span className={cn('inline-flex', className)} aria-hidden={label ? undefined : true} aria-label={label}>
        <Icon className="h-full w-full" />
      </span>
    )
  }

  return (
    <motion.span
      className={cn('inline-flex', className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      animate={{ y: [0, -2, 0], scale: [1, 1.04, 1] }}
      transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
    >
      <Icon className="h-full w-full" />
    </motion.span>
  )
}
