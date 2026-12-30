import { describe, expect, it } from 'vitest'
import { serviceDeskKind, serviceDeskSituation } from '@/lib/admin/serviceDeskSituation'

describe('staff service desk situations', () => {
  it('treats domain rows as registrar records without host login fields', () => {
    const situation = serviceDeskSituation({
      plan_id: 'domain-com',
      plan_name: '.com Domain Registration',
      tier: 'domain',
      customer_email: 'owner@example.com',
    })
    expect(serviceDeskKind({ plan_id: 'domain-in', plan_name: '.in Domain Registration' })).toBe('domain')
    expect(situation.kind).toBe('domain')
    expect(situation.showHostLogin).toBe(false)
    expect(situation.showOs).toBe(false)
    expect(situation.showPower).toBe(false)
    expect(situation.needsRegistration).toBe(true)
    expect(situation.nextAction).toMatch(/Register or sync/)
  })

  it('asks for a customer before credential delivery on compute', () => {
    const situation = serviceDeskSituation({
      plan_id: 'vps-standard',
      plan_name: 'VPS Standard',
      credential_pending: true,
      status: 'provisioning',
    })
    expect(situation.kind).toBe('compute')
    expect(situation.needsCustomer).toBe(true)
    expect(situation.showOs).toBe(true)
    expect(situation.nextAction).toMatch(/Attach the customer/)
  })

  it('keeps optional network fields off until they exist', () => {
    const empty = serviceDeskSituation({
      plan_id: 'email-starter',
      plan_name: 'Email Starter',
      customer_email: 'mail@example.com',
    })
    expect(empty.kind).toBe('email')
    expect(empty.hasIpv4).toBe(false)
    expect(empty.hasIpv6).toBe(false)
    expect(empty.hasPanel).toBe(false)
    expect(empty.hasConsole).toBe(false)
    const filled = serviceDeskSituation({
      plan_id: 'vps-standard',
      customer_email: 'mail@example.com',
      ip_address: '203.0.113.10',
      ipv6_address: '2001:db8::1',
      control_panel_url: 'https://panel.example',
    })
    expect(filled.hasIpv4).toBe(true)
    expect(filled.hasIpv6).toBe(true)
    expect(filled.hasPanel).toBe(true)
  })

  it('sends cloud SKUs to the matching staff desk without VPS power', () => {
    const situation = serviceDeskSituation({
      plan_id: 'storage-starter',
      plan_name: 'Storage Starter',
      customer_email: 'owner@example.com',
    })
    expect(situation.kind).toBe('storage')
    expect(situation.showPower).toBe(false)
    expect(situation.showOs).toBe(false)
    expect(situation.showHostLogin).toBe(false)
    expect(situation.desk.adminHref).toBe('/admin/storage/')
  })

  it('keeps shared hosting on the panel desk without VPS power', () => {
    const situation = serviceDeskSituation({
      plan_id: 'shared-starter',
      plan_name: 'Shared Starter',
      customer_email: 'owner@example.com',
      credential_pending: true,
    })
    expect(situation.kind).toBe('hosting')
    expect(situation.showPower).toBe(false)
    expect(situation.showOs).toBe(false)
    expect(situation.showHostLogin).toBe(true)
  })
})
