'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { buildHashtagSet, type TopicHashtagKey } from '@/lib/seo/hashtags'
import { cn } from '@/lib/utils'

/**
 * Visually light hashtag rail for footers / resource hubs.
 * Helps social scrapers + humans; not keyword stuffing in body copy.
 */
export function HashtagRail({
  topics = [],
  className,
}: {
  topics?: TopicHashtagKey[]
  className?: string
}) {
  const reduce = useReducedMotion()
  const tags = buildHashtagSet(topics).slice(0, 10)

  return (
    <ul
      className={cn(
        'flex flex-wrap gap-2 text-[11px] font-medium tracking-wide text-text-muted-v4',
        className
      )}
      aria-label="Topic tags"
    >
      {tags.map((tag, i) => (
        <motion.li
          key={tag}
          initial={reduce ? false : { opacity: 0, y: 6 }}
          whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.04, duration: 0.35 }}
          className="rounded-full border border-hairline px-2.5 py-1"
        >
          {tag}
        </motion.li>
      ))}
    </ul>
  )
}
