import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), 'utf8')
}

describe('company seat P0 desk writes', () => {
  it('lets operator seats reply on owner tickets and write owner service rows', () => {
    expect(read('app/api/portal/support/[id]/route.ts')).toMatch(/callerMayOperateSupportOwner/)
    expect(read('app/api/portal/support/[id]/route.ts')).toMatch(/eq\('user_id', ownerId\)/)
    expect(read('app/api/portal/support/[id]/attachments/route.ts')).toMatch(/ticket\.user_id/)
    expect(read('lib/support/macros.ts')).toMatch(/callerMayOperateSupportOwner/)
    expect(read('app/api/portal/server-action/route.ts')).toMatch(/loaded\.access\.ownerId/)
    expect(read('app/api/portal/server-action/route.ts')).toMatch(/eq\('user_id', ownerId\)/)
    expect(read('supabase/migrations/20261228060000_support_seat_writes_license_holders.sql')).toMatch(
      /insert_own_ticket_replies/
    )
    expect(read('app/api/portal/support/route.ts')).toMatch(/callerMayOperateSupportOwner/)
    expect(read('app/api/portal/support/route.ts')).toMatch(/userId: ownerId/)
    expect(read('app/(portal)/portal/support/page.tsx')).toMatch(/owner_id: ownerId/)
    expect(read('supabase/migrations/20261228070000_support_seat_ticket_create.sql')).toMatch(
      /insert_own_support_tickets/
    )
  })

  it('reads company holder licenses and entitles operator seats from the owner plan', () => {
    expect(read('lib/licensing/gate.ts')).toMatch(/callerModuleLicenseBlocks/)
    expect(read('app/api/portal/licenses/route.ts')).toMatch(/holder_id::text = ANY/)
    expect(read('lib/billing/entitlement.ts')).toMatch(/role === 'operator'/)
    expect(read('lib/billing/entitlement.ts')).toMatch(/\.in\('user_id', ownerIds\)/)
    expect(read('app/api/vdr/route.ts')).toMatch(/callerModuleLicenseBlocks/)
  })
})
