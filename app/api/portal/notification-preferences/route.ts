export const dynamic = 'force-dynamic'

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { ok, err } from '@/lib/core/api-response'
import {

  getNotificationPreferences,
  upsertNotificationPreferences,
} from '@/lib/notifications'
import { withDeskEvents } from '@/lib/bus/wrapDesk';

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
  return ok(prefs)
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

  const patch: Record<string, boolean> = {}
  for (const key of [
    'email_enabled',
    'sms_enabled',
    'push_enabled',
    'offers_enabled',
    'renewal_reminders_enabled',
  ] as const) {
    if (typeof body[key] === 'boolean') patch[key] = body[key]
  }

  try {
    const prefs = await upsertNotificationPreferences(supabase, data.user.id, patch)
    return ok(prefs)
  } catch (e) {
    console.error('[notification-preferences]', e instanceof Error ? e.message : e)
    return err('SAVE_FAILED', 'Could not save preferences', { status: 500 })
  }
}

const handlers = withDeskEvents('desk.alerts', { GET: deskGet, PUT: deskPut });
export const GET = handlers.GET;
export const PUT = handlers.PUT;
