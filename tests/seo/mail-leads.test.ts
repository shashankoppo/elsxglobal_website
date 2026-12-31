import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { allIndexableRoutes } from '@/lib/seo/routes'
import { getServiceWorkflow } from '@/lib/seo/management-layers'

const ROOT = process.cwd()

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8')
}

describe('mail, email desks, and lead conversion', () => {
  it('indexes start and why-vaulthost conversion pages', () => {
    const paths = new Set(allIndexableRoutes().map((route) => route.path))
    expect(paths.has('/start')).toBe(true)
    expect(paths.has('/why-vaulthost')).toBe(true)
    expect(getServiceWorkflow('/start')?.buyHref).toBe('/start/')
    expect(getServiceWorkflow('/why-vaulthost')?.staffHref).toBe('/admin/leads/')
    expect(getServiceWorkflow('/vaulthost/email')?.customerHref).toBe('/portal/email/')
  })

  it('keeps public conversion pages honest', () => {
    const start = read('app/(marketing)/start/page.tsx')
    const why = read('app/(marketing)/why-vaulthost/page.tsx')
    expect(start).toMatch(/\/api\/portal\/contact/)
    expect(start).toMatch(/project_brief/)
    expect(start).toMatch(/not a signed contract/i)
    expect(start).not.toMatch(/Gmail|Outlook|Google Workspace|cPanel/i)
    expect(why).toMatch(/No competitor price table|does not publish a competitor price table/i)
    expect(why).toMatch(/not an ICANN registrar/i)
    expect(why).not.toMatch(/Gmail|Outlook|Google Workspace|cPanel|AWS/i)
    expect(why).not.toMatch(/99\.99%/)
  })

  it('keeps mailbox desks adapter-ready and secret-safe', () => {
    const portal = read('app/api/portal/email/route.ts')
    const desk = read('app/(portal)/portal/email/email-desk.tsx')
    const action = read('app/api/portal/server-action/route.ts')
    const admin = read('app/admin/components/mail-desk.tsx')
    const log = read('lib/admin/actions/reportingReads.ts')
    expect(portal).toMatch(/requireAuth/)
    expect(portal).toMatch(/customerMayReceiveCredentials/)
    expect(portal).not.toMatch(/createServiceClient/)
    expect(desk).toMatch(/create_email_account/)
    expect(desk).toMatch(/delete_email_account/)
    expect(action).toMatch(/deleteMailbox/)
    expect(action).toMatch(/provisionMailbox/)
    expect(admin).toMatch(/Mailboxes/)
    expect(log).toMatch(/mailboxAdapter/)
    expect(log).not.toMatch(/password_hash/)
  })
})
