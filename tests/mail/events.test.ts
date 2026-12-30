import { describe, expect, it } from 'vitest'
import { MAIL_EVENTS } from '@/lib/mail/events'
import { renderMail } from '@/lib/mail/templates'
import { buildGuacamoleLaunchUrl, isBoundConsoleUrl } from '@/lib/console/guacamole'

describe('mail catalog', () => {
  it('lists the lifecycle events used in production', () => {
    expect(Object.keys(MAIL_EVENTS)).toEqual(
      expect.arrayContaining([
        'order_placed',
        'payment_received',
        'awaiting_credentials',
        'credentials_delivered',
        'ticket_created',
        'ticket_replied',
        'onion_request_update',
        'contact_lead',
        'staff_notice',
        'payment_failed',
        'wallet_topup',
        'refund_issued',
      ])
    )
  })

  it('renders credentials mail with console CTA', () => {
    const rendered = renderMail('credentials_delivered', {
      to: 'buyer@example.com',
      serviceId: 'svc_1',
      planName: 'VPS Standard',
      guacamoleUrl: 'https://lab.elsxglobal.com/guacamole/#/client/abc',
    })
    expect(rendered.subject).toContain('Provisioning complete')
    expect(rendered.html).toContain('https://lab.elsxglobal.com/guacamole/#/client/abc')
    expect(rendered.text).toContain('Guacamole:')
    const withoutIp = renderMail('credentials_delivered', {
      to: 'buyer@example.com',
      serviceId: 'svc_2',
      planName: 'VPS Standard',
    })
    expect(withoutIp.text).toContain('not included')
    expect(withoutIp.html).toContain('Not bound yet')
    expect(withoutIp.html).not.toContain('Open Guacamole')
  })

  it('escapes staff notice HTML and keeps the branded layout', () => {
    const rendered = renderMail('staff_notice', {
      to: 'buyer@example.com',
      subject: 'Account follow-up',
      message: 'Hello <script>alert(1)</script>',
    })
    expect(rendered.subject).toBe('Account follow-up')
    expect(rendered.html).toContain('Hello &lt;script&gt;alert(1)&lt;/script&gt;')
    expect(rendered.html).not.toContain('<script>alert(1)</script>')
    expect(rendered.html).toContain('Open support')
  })
})

describe('guacamole launch urls', () => {
  it('keeps absolute console urls', () => {
    expect(
      buildGuacamoleLaunchUrl({
        absoluteUrl: 'https://lab.elsxglobal.com/guacamole/#/client/MQBj',
      })
    ).toBe('https://lab.elsxglobal.com/guacamole/#/client/MQBj')
  })

  it('does not invent a console URL when staff saved none', () => {
    expect(buildGuacamoleLaunchUrl({})).toBeNull()
    expect(isBoundConsoleUrl('https://lab.elsxglobal.com/guacamole')).toBe(false)
    expect(isBoundConsoleUrl('https://lab.elsxglobal.com/guacamole/#/client/MQBj')).toBe(true)
  })

  it('launches a staff-saved homepage or host URL for this service', () => {
    expect(buildGuacamoleLaunchUrl({ absoluteUrl: 'https://lab.elsxglobal.com/guacamoloe' })).toBe(
      'https://lab.elsxglobal.com/guacamole',
    )
    expect(buildGuacamoleLaunchUrl({ absoluteUrl: 'https://lab.elsxglobal.com' })).toBe(
      'https://lab.elsxglobal.com/guacamole',
    )
    expect(buildGuacamoleLaunchUrl({ absoluteUrl: 'https://lab.elsxglobal.com/guacamole' })).toBe(
      'https://lab.elsxglobal.com/guacamole',
    )
  })
})
