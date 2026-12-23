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
        'onion_request_update',
        'contact_lead',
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
    expect(withoutIp.html).toContain('lab.elsxglobal.com/guacamole')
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

  it('defaults to the lab Guacamole base', () => {
    expect(buildGuacamoleLaunchUrl({})).toBe('https://lab.elsxglobal.com/guacamole')
  })

  it('corrects the misspelled path and a bare lab host', () => {
    expect(buildGuacamoleLaunchUrl({ absoluteUrl: 'https://lab.elsxglobal.com/guacamoloe' })).toBe(
      'https://lab.elsxglobal.com/guacamole'
    )
    expect(buildGuacamoleLaunchUrl({ absoluteUrl: 'https://lab.elsxglobal.com' })).toBe(
      'https://lab.elsxglobal.com/guacamole'
    )
  })
})
