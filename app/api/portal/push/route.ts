export const dynamic = 'force-dynamic'

import { requireAuth } from '@/lib/supabase/auth-helpers'
import { ok, err } from '@/lib/core/api-response'
import { getVapidPublicKey, smsConfigured, webPushConfigured } from '@/lib/notifications/push'
import { withDeskEvents } from '@/lib/bus/wrapDesk';


async function deskGet() {
  const configured = webPushConfigured()
  return ok({
    configured,
    publicKey: configured ? getVapidPublicKey() : null,
    smsConfigured: smsConfigured(),
    honesty: configured
      ? 'Browser push can subscribe when the browser grants permission.'
      : 'Browser push stays unavailable until VAPID keys are configured.',
  })
}

async function deskPost(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 })
  }

  const endpoint = String(body.endpoint || '').trim()
  const p256dh = String((body.keys as { p256dh?: string } | undefined)?.p256dh || body.p256dh || '')
  const authKey = String((body.keys as { auth?: string } | undefined)?.auth || body.auth || '')
  if (!endpoint || !p256dh || !authKey) {
    return err('BAD_REQUEST', 'endpoint and keys required', { status: 400 })
  }

  const { error } = await auth.supabase.from('push_subscriptions').upsert(
    {
      user_id: auth.userId,
      endpoint,
      p256dh,
      auth: authKey,
      user_agent: request.headers.get('user-agent')?.slice(0, 240) || null,
      active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' }
  )
  if (error) {
    return err('PUSH_ERROR', 'Could not save subscription', { status: 500 })
  }
  return ok({ saved: true })
}

async function deskDelete(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 })
  }
  const endpoint = String(body.endpoint || '').trim()
  if (!endpoint) return err('BAD_REQUEST', 'endpoint required', { status: 400 })

  await auth.supabase
    .from('push_subscriptions')
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq('user_id', auth.userId)
    .eq('endpoint', endpoint)

  return ok({ removed: true })
}

const handlers = withDeskEvents('desk.alerts', { GET: deskGet, POST: deskPost, DELETE: deskDelete });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
