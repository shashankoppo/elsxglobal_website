import { describe, expect, it } from 'vitest'
import { MAIL_EVENTS } from '@/lib/mail/events'
import { renderMail } from '@/lib/mail/templates'
import { buildGuacamoleLaunchUrl } from '@/lib/console/guacamole'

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
        'contact_lead',
      ])
    )
  })

  it('renders credentials mail with console CTA', () => {
    const rendered = renderMail('credentials_delivered', {
      to: 'buyer@example.com',
      serviceId: 'svc_1',
      planName: 'VPS Standard',
      guacamoleUrl: 'https://console.elsxglobal.com/#/client/abc',
    })
    expect(rendered.subject).toContain('Access ready')
    expect(rendered.html).toContain('https://console.elsxglobal.com/#/client/abc')
    expect(rendered.text).toContain('Console:')
  })
})

describe('guacamole launch urls', () => {
  it('keeps absolute console urls', () => {
    expect(
      buildGuacamoleLaunchUrl({
        absoluteUrl: 'https://console.elsxglobal.com/#/client/MQBj',
      })
    ).toBe('https://console.elsxglobal.com/#/client/MQBj')
  })
})
