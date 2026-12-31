import type { SupabaseClient } from '@supabase/supabase-js'

export type PushSubscriptionRow = {
  endpoint: string
  p256dh: string
  auth: string
}

export function webPushConfigured(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT
  )
}

/** True only when Twilio account, token, and from-number are all present. */
export function smsConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER
  )
}

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null
}

/**
 * Send a Web Push payload when VAPID is configured and the user opted in.
 * Uses optional `web-push` package when installed; otherwise no-ops cleanly.
 */
export async function sendWebPushToUser(
  admin: SupabaseClient,
  userId: string,
  payload: { title: string; body: string; href?: string | null }
): Promise<{ sent: number; skipped?: string }> {
  if (!webPushConfigured()) return { sent: 0, skipped: 'vapid not configured' }

  const { data: rows } = await admin
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .eq('user_id', userId)
    .eq('active', true)
    .limit(20)

  if (!rows?.length) return { sent: 0, skipped: 'no subscriptions' }

  let webpush: typeof import('web-push')
  try {
    webpush = await import('web-push')
  } catch {
    return { sent: 0, skipped: 'web-push package not installed' }
  }

  webpush.setVapidDetails(
    String(process.env.VAPID_SUBJECT),
    String(process.env.VAPID_PUBLIC_KEY),
    String(process.env.VAPID_PRIVATE_KEY)
  )

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    href: payload.href || '/portal/notifications',
  })

  let sent = 0
  for (const row of rows) {
    try {
      await webpush.sendNotification(
        {
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        },
        body
      )
      sent += 1
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode
      if (status === 404 || status === 410) {
        await admin
          .from('push_subscriptions')
          .update({ active: false, updated_at: new Date().toISOString() })
          .eq('endpoint', row.endpoint)
      } else {
        console.error('[push]', err instanceof Error ? err.message : err)
      }
    }
  }
  return { sent }
}

/** Optional Twilio SMS when TWILIO_* env is present. */
export async function sendSmsIfConfigured(
  toPhone: string | null | undefined,
  message: string
): Promise<{ sent: boolean; skipped?: string }> {
  const sid = process.env.TWILIO_ACCOUNT_SID
  const token = process.env.TWILIO_AUTH_TOKEN
  const from = process.env.TWILIO_FROM_NUMBER
  if (!sid || !token || !from) return { sent: false, skipped: 'twilio not configured' }
  const phone = String(toPhone || '').trim()
  if (!phone) return { sent: false, skipped: 'no phone' }

  try {
    const auth = Buffer.from(`${sid}:${token}`).toString('base64')
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ To: phone, From: from, Body: message.slice(0, 320) }),
      }
    )
    if (!res.ok) {
      const text = await res.text()
      console.error('[sms]', res.status, text.slice(0, 200))
      return { sent: false, skipped: 'twilio error' }
    }
    return { sent: true }
  } catch (err) {
    console.error('[sms]', err instanceof Error ? err.message : err)
    return { sent: false, skipped: 'exception' }
  }
}
