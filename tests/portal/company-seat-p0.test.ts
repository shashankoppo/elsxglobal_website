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

  it('lets billing and operator seats pay company orders and create on the owner', () => {
    expect(read('lib/portal/serviceAccess.ts')).toMatch(/callerMayBillOwner/)
    expect(read('app/api/razorpay/create-order/route.ts')).toMatch(/callerMayBillOwner/)
    expect(read('app/api/razorpay/verify/route.ts')).toMatch(/callerMayBillOwner/)
    expect(read('app/api/payments/create-charge/route.ts')).toMatch(/callerMayBillOwner/)
    expect(read('app/api/payments/manual/route.ts')).toMatch(/callerMayBillOwner/)
    expect(read('app/api/checkout/create/route.ts')).toMatch(/orderOwnerId/)
    expect(read('lib/portal/cloudDeskAccess.ts')).toMatch(/operatorOwners.length === 1/)
    expect(read('app/api/cloud/ai-gateway/route.ts')).toMatch(/resolveCloudCreateOwnerId/)
    expect(read('app/api/v1/analytics/query/route.ts')).toMatch(/listAccessibleOwnerIds/)
    expect(read('app/api/vdr/route.ts')).toMatch(/listAccessibleOwnerIds/)
    expect(read('app/api/portal/server-action/route.ts')).toMatch(/resolveCloudCreateOwnerId/)
    expect(read('app/api/services/metrics/route.ts')).toMatch(/resolveCustomerServiceAccess/)
    expect(read('supabase/migrations/20261228080000_billing_seat_order_writes.sql')).toMatch(
      /insert_own_hosting_orders/
    )
    expect(read('supabase/migrations/20261228081000_seat_ai_analytics_vdr_byo.sql')).toMatch(
      /api_keys_select_seat/
    )
    expect(read('app/api/cloud/billing/route.ts')).toMatch(/listBillingOwnerIds/)
    expect(read('app/api/portal/retainers/route.ts')).toMatch(/listAccessibleOwnerIds/)
    expect(read('app/api/portal/api-keys/route.ts')).toMatch(/resolveCloudCreateOwnerId/)
    expect(read('app/api/portal/support/route.ts')).toMatch(/ownerEmail/)
    expect(read('supabase/migrations/20261228082000_seat_retainers_wallet_email.sql')).toMatch(
      /select_own_retainer_ledgers/
    )
  })
})
