/**
 * Support SLA clocks — internal ops targets (not a marketed guarantee).
 * Aligns with portal priority bands.
 */

export type TicketPriority = 'urgent' | 'high' | 'normal' | 'low' | string

/** First-response target in minutes by priority. */
export const SLA_FIRST_RESPONSE_MINUTES: Record<string, number> = {
  urgent: 60, // P1 ~1h
  critical: 60, // alias used in portal forms
  high: 4 * 60, // P2 ~4h
  normal: 8 * 60, // P3 ~8h
  medium: 8 * 60,
  low: 24 * 60, // P4 ~24h
}

export type SlaClock = {
  priority: string
  createdAt: string | null
  firstResponseAt: string | null
  resolvedAt: string | null
  firstResponseDueAt: string | null
  firstResponseBreached: boolean
  firstResponseMet: boolean | null
  ageMinutes: number | null
}

export function computeSlaClock(input: {
  priority?: string | null
  created_at?: string | null
  first_response_at?: string | null
  resolved_at?: string | null
  now?: Date
}): SlaClock {
  const now = input.now || new Date()
  const priority = String(input.priority || 'normal').toLowerCase()
  const createdAt = input.created_at || null
  const firstResponseAt = input.first_response_at || null
  const resolvedAt = input.resolved_at || null
  const targetMin = SLA_FIRST_RESPONSE_MINUTES[priority] ?? SLA_FIRST_RESPONSE_MINUTES.normal

  let firstResponseDueAt: string | null = null
  let ageMinutes: number | null = null
  let firstResponseBreached = false
  let firstResponseMet: boolean | null = null

  if (createdAt) {
    const created = new Date(createdAt)
    if (!Number.isNaN(created.getTime())) {
      const due = new Date(created.getTime() + targetMin * 60_000)
      firstResponseDueAt = due.toISOString()
      ageMinutes = Math.max(0, Math.round((now.getTime() - created.getTime()) / 60_000))

      if (firstResponseAt) {
        const fr = new Date(firstResponseAt)
        firstResponseMet = !Number.isNaN(fr.getTime()) && fr.getTime() <= due.getTime()
        firstResponseBreached = firstResponseMet === false
      } else if (!resolvedAt) {
        firstResponseBreached = now.getTime() > due.getTime()
      }
    }
  }

  return {
    priority,
    createdAt,
    firstResponseAt,
    resolvedAt,
    firstResponseDueAt,
    firstResponseBreached,
    firstResponseMet,
    ageMinutes,
  }
}

export function formatSlaBadge(clock: SlaClock): string {
  if (clock.resolvedAt) return 'Resolved'
  if (clock.firstResponseAt) {
    return clock.firstResponseMet ? 'FR met' : 'FR late'
  }
  if (clock.firstResponseBreached) return 'FR breached'
  return 'Awaiting FR'
}
