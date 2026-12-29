import { createClient } from '@/lib/supabase/resilientClient'
import { type SupabaseClient } from '@supabase/supabase-js'
import { getNotificationPreferences } from '@/lib/notifications/preferences'
import type { NotifyInput } from '@/lib/notifications/types'

function adminClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || key.includes('placeholder')) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export type NotifyResult = {
  notificationId: string | null
  emailed: boolean
  skipped?: string
}

/**
 * Insert an in-app notification and optionally email (respecting prefs).
 * Never throws to callers — lifecycle paths must stay resilient.
 */
export async function notifyUser(input: NotifyInput): Promise<NotifyResult> {
  try {
    const admin = adminClient()
    if (!admin) return { notificationId: null, emailed: false, skipped: 'no admin client' }

    const prefs = await getNotificationPreferences(admin, input.userId)

    if (input.type === 'offer' && !prefs.offers_enabled) {
      return { notificationId: null, emailed: false, skipped: 'offers disabled' }
    }
    if (input.type === 'renewal' && !prefs.renewal_reminders_enabled) {
      return { notificationId: null, emailed: false, skipped: 'renewal reminders disabled' }
    }

    const { data, error } = await admin
      .from('notifications')
      .insert({
        user_id: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        severity: input.severity || 'info',
        href: input.href || null,
        related_type: input.relatedType || null,
        related_id: input.relatedId || null,
        read: false,
      })
      .select('id')
      .single()

    if (error) {
      console.error('[notify] insert failed:', error.message)
      return { notificationId: null, emailed: false, skipped: error.message }
    }

    let emailed = false
    const wantEmail = Boolean(input.email?.event)
    const allowEmail =
      input.forceEmail ||
      input.type === 'security' ||
      (prefs.email_enabled && wantEmail)

    let userEmail: string | undefined
    let userPhone: string | undefined
    if (allowEmail || prefs.push_enabled || prefs.sms_enabled) {
      const { data: userRes } = await admin.auth.admin.getUserById(input.userId)
      userEmail = userRes.user?.email || undefined
      const meta = (userRes.user?.user_metadata || {}) as Record<string, unknown>
      userPhone =
        (typeof meta.phone === 'string' && meta.phone) ||
        (typeof meta.phone_e164 === 'string' && meta.phone_e164) ||
        undefined
    }

    if (allowEmail && input.email?.event) {
      const to = input.email.to || userEmail
      if (to) {
        const { emitMailEvent } = await import('@/lib/mail')
        const result = await emitMailEvent(input.email.event, {
          to,
          serviceId: input.email.serviceId,
          orderId: input.email.orderId,
          planName: input.email.planName,
          subject: input.email.offerTitle || input.title,
          message: input.message,
          href: input.href || undefined,
          daysLeft: input.email.daysLeft,
        })
        emailed = Boolean(result.sent)
      }
    }

    if (prefs.push_enabled) {
      const { sendWebPushToUser } = await import('@/lib/notifications/push')
      void sendWebPushToUser(admin, input.userId, {
        title: input.title,
        body: input.message,
        href: input.href,
      })
    }

    if (prefs.sms_enabled) {
      const phone = prefs.phone_e164 || userPhone
      const { sendSmsIfConfigured } = await import('@/lib/notifications/push')
      void sendSmsIfConfigured(phone, `${input.title}: ${input.message}`)
    }

    return { notificationId: data?.id ? String(data.id) : null, emailed }
  } catch (err) {
    console.error('[notify]', err instanceof Error ? err.message : err)
    return { notificationId: null, emailed: false, skipped: 'exception' }
  }
}

/** Convenience for order/payment/credential lifecycle mirrors. */
export async function notifyBillingEvent(input: {
  userId: string
  title: string
  message: string
  href?: string
  relatedId?: string
  severity?: NotifyInput['severity']
}): Promise<void> {
  await notifyUser({
    userId: input.userId,
    type: 'billing',
    title: input.title,
    message: input.message,
    href: input.href,
    relatedType: 'order',
    relatedId: input.relatedId,
    severity: input.severity || 'info',
  })
}
