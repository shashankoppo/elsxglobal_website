import { CONTACT } from '@/lib/contact'
import { emitMailEvent } from '@/lib/mail'
import { createUserScopedClient } from '@/lib/supabase/server'
import { ok, err } from '@/lib/core/api-response'
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit'
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic'

/**
 * Public marketing contact form. Unauthenticated submit is allowed.
 * Lead rows are inserted with the cookie/anon client so RLS applies
 * (INSERT for anon + authenticated, no public SELECT). Mail stays on
 * the existing helper. This route does not go through Action Gateway.
 */
async function deskPost(request: Request) {
  try {
    const body = await request.json()
    const name = String(body.name || '').trim()
    const email = String(body.email || '').trim().toLowerCase()
    const company = String(body.company || '').trim()
    const service = String(body.service || body.service_interest || '').trim()
    const message = String(body.message || '').trim()
    const projectType = String(body.projectType || '').trim()
    const timeline = String(body.timeline || '').trim()
    const budgetBand = String(body.budgetBand || '').trim()
    const sourceRaw = String(body.source || 'contact_form').trim() || 'contact_form'
    const source = sourceRaw === 'project_brief' ? 'project_brief' : 'contact_form'

    const ip = clientIpFromHeaders(request.headers)
    const budget = consumeRateLimit(`contact:${ip}`, { limit: 8, windowMs: 10 * 60_000 })
    if (!budget.ok) {
      return err('RATE_LIMITED', 'Too many messages from this network. Try again later.', { status: 429 })
    }

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 8) {
      return err('VALIDATION_ERROR', 'Name, email, and a short message are required', { status: 400 })
    }

    const supabase = createUserScopedClient()
    const { error: insertError } = await supabase.from('leads').insert({
      full_name: name,
      work_email: email,
      company: company || null,
      intent: service || 'contact',
      message,
      source,
      status: 'new',
      metadata: {
        ...(service ? { service_interest: service } : {}),
        ...(projectType ? { project_type: projectType } : {}),
        ...(timeline ? { timeline } : {}),
        ...(budgetBand ? { budget_band: budgetBand } : {}),
      },
    })

    if (insertError) {
      console.error('[contact] lead insert failed')
      return err('CONTACT_FAILED', 'Failed to submit your message. Email us directly.', { status: 500 })
    }

    const mail = await emitMailEvent('contact_lead', {
      to: CONTACT.email.general,
      name,
      email,
      company,
      serviceInterest: service,
      message,
    })

    return ok({
      received: true,
      mailed: Boolean(mail.sent),
    })
  } catch (e) {
    console.error('[contact]', e instanceof Error ? e.message : e)
    return err('CONTACT_FAILED', 'Failed to submit your message. Email us directly.', { status: 500 })
  }
}

const handlers = withDeskEvents('portal.support', { POST: deskPost });
export const POST = handlers.POST;
