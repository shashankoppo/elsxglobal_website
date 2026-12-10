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

export type RenewalReminderResult = {
  scanned: number
  sent: number
  skipped: number
  failed: number
}

/**
 * Send portal + email reminders for services renewing in 7 / 3 / 1 days.
 * Idempotent via renewal_reminder_log (service_id, reminder_day).
 */
export async function runRenewalReminderCollector(
  admin: SupabaseClient
): Promise<RenewalReminderResult> {
  const result: RenewalReminderResult = { scanned: 0, sent: 0, skipped: 0, failed: 0 }

  const horizon = new Date()
  horizon.setUTCDate(horizon.getUTCDate() + 8)

  const { data: services, error } = await admin
    .from('hosting_services')
    .select('id,user_id,plan_name,status,renewal_date')
    .in('status', ['active', 'pending_provisioning'])
    .not('renewal_date', 'is', null)
    .lte('renewal_date', horizon.toISOString())
    .limit(500)

  if (error) {
    console.error('[renewalReminders]', error.message)
    result.failed += 1
    return result
  }

  for (const svc of services || []) {
    result.scanned += 1
    const renewRaw = svc.renewal_date
    if (!renewRaw || !svc.user_id) {
      result.skipped += 1
      continue
    }
    const renewAt = new Date(renewRaw)
    if (Number.isNaN(renewAt.getTime())) {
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
