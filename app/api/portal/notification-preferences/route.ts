export const dynamic = 'force-dynamic'

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { ok, err } from '@/lib/core/api-response'
import {
  getNotificationPreferences,
  upsertNotificationPreferences,
} from '@/lib/notifications'
import { smsConfigured, webPushConfigured } from '@/lib/notifications/push'
import { resolveMailTransportReady } from '@/lib/mail'
import { withDeskEvents } from '@/lib/bus/wrapDesk';

const PHONE_E164 = /^\+[1-9]\d{7,14}$/

async function channelAvailability() {
  let mailReady = false
  try {
    mailReady = await resolveMailTransportReady()
  } catch {
    mailReady = false
  }
  return {
    mailReady,
    pushConfigured: webPushConfigured(),
    smsConfigured: smsConfigured(),
  }
}

function prefsPayload(
  prefs: Awaited<ReturnType<typeof getNotificationPreferences>>,
  channels: Awaited<ReturnType<typeof channelAvailability>>
) {
  return { ...prefs, channels }
}

function userClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return null
  const cookieStore = cookies()
  return createServerClient(url, anon, {
    cookieOptions: { name: 'elsxglobal-auth-token' },
    cookies: { getAll: () => cookieStore.getAll() },
  })
}

async function deskGet() {
  const supabase = userClient()
  if (!supabase) return err('CONFIG', 'Server configuration error', { status: 500 })

  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 })
  }

  const prefs = await getNotificationPreferences(supabase, data.user.id)
  return ok(prefsPayload(prefs, await channelAvailability()))
}

async function deskPut(request: Request) {
  const supabase = userClient()
  if (!supabase) return err('CONFIG', 'Server configuration error', { status: 500 })

  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 })
  }

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 })
  }

  const patch: {
    email_enabled?: boolean
    sms_enabled?: boolean
    push_enabled?: boolean
    offers_enabled?: boolean
    renewal_reminders_enabled?: boolean
    phone_e164?: string | null
  } = {}
  for (const key of [
    'email_enabled',
    'sms_enabled',
    'push_enabled',
    'offers_enabled',
    'renewal_reminders_enabled',
  ] as const) {
    if (typeof body[key] === 'boolean') patch[key] = body[key]
  }
  if (body.phone_e164 === null || body.phone_e164 === '') {
    patch.phone_e164 = null
  } else if (typeof body.phone_e164 === 'string') {
    const phone = body.phone_e164.trim()
    if (!PHONE_E164.test(phone)) {
      return err('BAD_REQUEST', 'phone_e164 must be E.164, for example +15551234567', { status: 400 })
    }
    patch.phone_e164 = phone
  }

  try {
    const prefs = await upsertNotificationPreferences(supabase, data.user.id, patch)
    return ok(prefsPayload(prefs, await channelAvailability()))
  } catch (e) {
    console.error('[notification-preferences]', e instanceof Error ? e.message : e)
    return err('SAVE_FAILED', 'Could not save preferences', { status: 500 })
  }
}

async function deskPost(request: Request) {
  return deskPut(request)
}

const handlers = withDeskEvents('desk.alerts', { GET: deskGet, PUT: deskPut, POST: deskPost });
export const GET = handlers.GET;
export const PUT = handlers.PUT;
export const POST = handlers.POST;
