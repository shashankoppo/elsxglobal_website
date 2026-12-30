import { requireAuth } from '@/lib/supabase/auth-helpers'
import { emitMailEvent, type MailEventId } from '@/lib/mail'
import { ok, err } from '@/lib/core/api-response'
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic'

/** Customer-triggered mail events only (never staff-only templates). */
const ALLOWED: MailEventId[] = ['order_placed']

async function deskPost(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  if (!auth.user.email) {
    return err('EMAIL_REQUIRED', 'Account email required', { status: 400 })
  }

  try {
    const body = await request.json()
    const event = String(body.event || '') as MailEventId
    if (!ALLOWED.includes(event)) {
      return err('FORBIDDEN', 'Event not allowed', { status: 403 })
    }

    const result = await emitMailEvent(event, {
      to: auth.user.email,
      orderId: body.orderId ? String(body.orderId) : undefined,
      planName: body.planName ? String(body.planName) : undefined,
      email: auth.user.email,
    })

    return ok({ sent: result.sent, skipped: result.skipped || false })
  } catch (e) {
    console.error('[mail-event]', e instanceof Error ? e.message : e)
    return err('MAIL_EVENT_FAILED', 'Mail event failed', { status: 500 })
  }
}

const handlers = withDeskEvents('desk.email-service', { POST: deskPost });
export const POST = handlers.POST;
