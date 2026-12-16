import type { SupabaseClient } from '@supabase/supabase-js'
import { notifyUser } from '@/lib/notifications/notify'

const REMINDER_DAYS = [7, 3, 1] as const

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

function daysUntil(target: Date, from = new Date()): number {
  const a = startOfUtcDay(from).getTime()
  const b = startOfUtcDay(target).getTime()
  return Math.round((b - a) / (24 * 60 * 60 * 1000))
}

function coalesceRenewal(svc: {
  next_renewal_at?: string | null
  renewal_date?: string | null
}): Date | null {
  const raw = svc.next_renewal_at || svc.renewal_date
  if (!raw) return null
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

export type RenewalReminderResult = {
  scanned: number
  sent: number
  skipped: number
  failed: number
}

/**
 * Send portal + email reminders for services renewing in 7 / 3 / 1 days.
 * Uses next_renewal_at with renewal_date fallback (aligned with portal/admin).
 * Idempotent via renewal_reminder_log (service_id, reminder_day).
 */
export async function runRenewalReminderCollector(
  admin: SupabaseClient
): Promise<RenewalReminderResult> {
  const result: RenewalReminderResult = { scanned: 0, sent: 0, skipped: 0, failed: 0 }
  try {
    const { issueUpcomingRenewalInvoices } = await import('@/lib/billing/subscriptionLifecycle')
    await issueUpcomingRenewalInvoices(admin)
  } catch (e) {
    console.warn('[renewalReminders] invoice open skipped', e instanceof Error ? e.message : e)
  }

  try {
    const { createRenewalPaymentLinks } = await import('@/lib/billing/renewalPaymentLinks')
    await createRenewalPaymentLinks(admin, { maxDays: 3, limit: 40 })
  } catch (e) {
    console.warn('[renewalReminders] payment links skipped', e instanceof Error ? e.message : e)
  }

  const horizon = new Date()
  horizon.setUTCDate(horizon.getUTCDate() + 8)
  const horizonIso = horizon.toISOString()

  // Prefer next_renewal_at; also pick rows that only have renewal_date.
  const { data: byNext, error: errNext } = await admin
    .from('hosting_services')
    .select('id,user_id,plan_name,status,renewal_date,next_renewal_at')
    .in('status', ['active', 'pending_provisioning'])
    .not('next_renewal_at', 'is', null)
    .lte('next_renewal_at', horizonIso)
    .limit(500)

  const { data: byRenewal, error: errRenewal } = await admin
    .from('hosting_services')
    .select('id,user_id,plan_name,status,renewal_date,next_renewal_at')
    .in('status', ['active', 'pending_provisioning'])
    .is('next_renewal_at', null)
    .not('renewal_date', 'is', null)
    .lte('renewal_date', horizonIso)
    .limit(500)

  if (errNext || errRenewal) {
    console.error('[renewalReminders]', errNext?.message || errRenewal?.message)
    result.failed += 1
    return result
  }

  type SvcRow = {
    id: string
    user_id: string | null
    plan_name: string | null
    status: string | null
    renewal_date: string | null
    next_renewal_at: string | null
  }
  const map = new Map<string, SvcRow>()
  for (const row of [...(byNext || []), ...(byRenewal || [])] as SvcRow[]) {
    map.set(String(row.id), row)
  }

  for (const svc of map.values()) {
    result.scanned += 1
    if (!svc.user_id) {
      result.skipped += 1
      continue
    }
    const renewAt = coalesceRenewal(svc)
    if (!renewAt) {
      result.skipped += 1
      continue
    }
    const left = daysUntil(renewAt)
    if (!(REMINDER_DAYS as readonly number[]).includes(left)) {
      result.skipped += 1
      continue
    }

    const { data: existing } = await admin
      .from('renewal_reminder_log')
      .select('id')
      .eq('service_id', svc.id)
      .eq('reminder_day', left)
      .maybeSingle()

    if (existing) {
      result.skipped += 1
      continue
    }

    const planName = String(svc.plan_name || 'VaultHost service')
    const notify = await notifyUser({
      userId: String(svc.user_id),
      type: 'renewal',
      title: `Renewal in ${left} day${left === 1 ? '' : 's'}`,
      message: `${planName} renews on ${renewAt.toISOString().slice(0, 10)}. Review billing so access continues.`,
      severity: left <= 1 ? 'warn' : 'info',
      href: '/portal/billing',
      relatedType: 'service',
      relatedId: String(svc.id),
      email: {
        event: 'renewal_reminder',
        serviceId: String(svc.id),
        planName,
        daysLeft: left,
      },
    })

    if (!notify.notificationId && notify.skipped) {
      result.skipped += 1
      continue
    }

    const { error: logErr } = await admin.from('renewal_reminder_log').insert({
      service_id: svc.id,
      user_id: svc.user_id,
      reminder_day: left,
      notification_id: notify.notificationId,
    })

    if (logErr) {
      console.error('[renewalReminders] log insert:', logErr.message)
      result.failed += 1
    } else {
      result.sent += 1
    }
  }

  return result
}
