import { CONTACT } from '@/lib/contact'
import { emitMailEvent } from '@/lib/mail'
import { createClient } from '@supabase/supabase-js'
import { ok, err } from '@/lib/core/api-response'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const name = String(body.name || '').trim()
    const email = String(body.email || '').trim().toLowerCase()
    const company = String(body.company || '').trim()
    const service = String(body.service || body.service_interest || '').trim()
    const message = String(body.message || '').trim()

    if (!name || !email.includes('@') || message.length < 8) {
      return err('VALIDATION_ERROR', 'Name, email, and a short message are required', { status: 400 })
    }

    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (url && key && !key.includes('placeholder')) {
      const admin = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
      await admin.from('leads').insert({
        name,
        email,
        company: company || null,
        service_interest: service || null,
        message,
        source: 'contact_form',
        status: 'new',
      })
    }

    await emitMailEvent('contact_lead', {
      to: CONTACT.email.general,
      name,
      email,
      company,
      serviceInterest: service,
      message,
    })

    return ok({ received: true })
  } catch (e) {
    console.error('[contact]', e instanceof Error ? e.message : e)
    return err('CONTACT_FAILED', 'Failed to submit your message. Email us directly.', { status: 500 })
  }
}
