export const dynamic = 'force-dynamic'

/**
 * POST /api/platform/notifications/collect
 * Daily renewal reminder collector (7 / 3 / 1 days).
 * Auth: x-admin-secret (cron) or staff session.
 */

import { createClient } from '@/lib/supabase/resilientClient'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import crypto from 'crypto'
import { ok, err } from '@/lib/core/api-response'
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege'
import { runRenewalReminderCollector } from '@/lib/notifications'

function timingSafeSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'http://api-gw:8000'
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !serviceKey || !anonKey) {
    return err('CONFIG', 'Server configuration error', { status: 500 })
  }

  let authorized = timingSafeSecret(
    request.headers.get('x-admin-secret'),
    process.env.ADMIN_SECRET
  )

  if (!authorized) {
    const cookieStore = cookies()
    const supabase = createServerClient(supabaseUrl, anonKey, {
      cookieOptions: { name: 'elsxglobal-auth-token' },
      cookies: { getAll: () => cookieStore.getAll() },
    })
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user || !isStaffAdminFromAppMetadata(data.user)) {
      return err('FORBIDDEN', 'Staff admin or admin secret required', { status: 403 })
    }
    authorized = true
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })

  const result = await runRenewalReminderCollector(supabaseAdmin)

  let mail = { scanned: 0, sent: 0, failed: 0, skipped: 0 }
  try {
    const { drainMailOutbox } = await import('@/lib/mail/outbox')
    mail = await drainMailOutbox(50)
  } catch (e) {
    console.warn(
      '[notifications/collect] mail drain skipped',
      e instanceof Error ? e.message : e
    )
  }

  let budgets = { scanned: 0, alerted: 0, skipped: 0 }
  try {
    const { runOrgBudgetAlertCollector } = await import('@/lib/billing/orgBudgets')
    budgets = await runOrgBudgetAlertCollector(supabaseAdmin)
  } catch (e) {
    console.warn(
      '[notifications/collect] org budgets skipped',
      e instanceof Error ? e.message : e
    )
  }

  let expiry = { scanned: 0, expired: 0, suspended: 0, skipped: 0 }
  try {
    const { expireDueSubscriptions } = await import('@/lib/billing/expireSubscriptions')
    expiry = await expireDueSubscriptions(supabaseAdmin)
  } catch (e) {
    console.warn(
      '[notifications/collect] period-end expiry skipped',
      e instanceof Error ? e.message : e
    )
  }

  return ok({
    ...result,
    budgets,
    mail,
    expiry,
    message:
      result.sent === 0
        ? 'No renewal reminders due (honest empty)'
        : `Sent ${result.sent} renewal reminder(s)`,
  })
}
