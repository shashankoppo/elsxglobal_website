import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/supabase/auth-helpers'
import { CUSTOMER_SERVICE_DETAIL_SELECT, CUSTOMER_SERVICE_DETAIL_SELECT_FALLBACK } from '@/lib/portal/customerServiceSelect'
import {
  customerMayReceiveCredentials,
  customerServicesPayloadLeaksSecret,
} from '@/lib/portal/customerServices'
import { listAccessibleOwnerIds, resolveCustomerServiceAccess } from '@/lib/portal/serviceAccess'
import { readAccountEmailSends, type SendClient } from '@/lib/portal/email-sends'

export const dynamic = 'force-dynamic'

const EMAIL_PLAN_IDS = new Set(['email-starter', 'email-business'])

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId)
  const ownerFilter = ownerIds.length ? ownerIds : [auth.userId]
  const loadEmailServices = (select: string) =>
    auth.supabase
      .from('hosting_services')
      .select(select)
      .in('user_id', ownerFilter)
      .order('created_at', { ascending: false })
      .limit(100)
  const primary = await loadEmailServices(CUSTOMER_SERVICE_DETAIL_SELECT)
  const { data: services, error: serviceError } = primary.error
    ? await loadEmailServices(CUSTOMER_SERVICE_DETAIL_SELECT_FALLBACK)
    : primary

  if (serviceError) {
    return NextResponse.json({ error: 'Could not load email services.' }, { status: 500 })
  }

  const emailServices = []
  const relatedIds: string[] = []
  for (const row of (services || []) as unknown as Record<string, unknown>[]) {
    const planId = asText(row.plan_id)
    if (!(EMAIL_PLAN_IDS.has(planId) || asText(row.plan_name).toLowerCase().includes('email'))) {
      continue
    }
    const access = await resolveCustomerServiceAccess(auth.supabase, row, auth.userId)
    if (!access.allowed) continue
    const serviceId = asText(row.id)
    if (serviceId) relatedIds.push(serviceId)
    const orderId = asText(row.order_id)
    if (orderId) relatedIds.push(orderId)
    emailServices.push({
      id: row.id,
      plan_id: row.plan_id,
      plan_name: row.plan_name,
      domain: row.domain || row.hostname || null,
      status: row.status,
      setup_status: row.setup_status,
      credentialsReady: customerMayReceiveCredentials(row, auth.userId, access),
      domainReady: Boolean(asText(row.domain) || asText(row.hostname)),
    })
  }

  const { data: mailboxes, error: mailError } = await auth.supabase
    .from('email_accounts')
    .select('id, user_id, domain, local_part, forward_to, storage_quota_mb, storage_used_mb, status, created_at')
    .in('user_id', ownerIds.length ? ownerIds : [auth.userId])
    .order('created_at', { ascending: false })
    .limit(200)

  if (mailError) {
    return NextResponse.json({ error: 'Could not load mailboxes.' }, { status: 500 })
  }

  const { data: orders } = await auth.supabase
    .from('hosting_orders')
    .select('id')
    .in('user_id', ownerFilter)
    .order('created_at', { ascending: false })
    .limit(200)
  for (const row of (orders || []) as Array<{ id?: unknown }>) {
    const orderId = asText(row.id)
    if (orderId) relatedIds.push(orderId)
  }

  const mailboxRows = (mailboxes || []) as Array<{ id?: unknown; domain?: unknown; local_part?: unknown }>
  const mailboxRecipients: string[] = []
  for (const row of mailboxRows) {
    const mailboxId = asText(row.id)
    if (mailboxId) relatedIds.push(mailboxId)
    const local = asText(row.local_part)
    const domain = asText(row.domain)
    if (local && domain) mailboxRecipients.push(`${local}@${domain}`)
  }

  const sendLog = await readAccountEmailSends(auth.supabase as unknown as SendClient, {
    email: asText(auth.user.email),
    relatedIds,
    mailboxRecipients,
  })

  const payload = {
    services: emailServices,
    mailboxes: mailboxes || [],
    sends: sendLog.sends,
    sendSource: sendLog.source,
    sendsUnavailable: sendLog.unavailable,
    workflow: [
      'Buy email-starter or email-business.',
      'Wait for staff or adapter fulfillment and recorded credentials.',
      'Save a domain on the service, then create the mailbox.',
      'Publish MX, SPF, DKIM, and DMARC at the domain owner. This desk does not auto-write those records.',
      'Read stored mail_outbox and email_log rows for this account. Empty stays empty.',
    ],
    honesty:
      'Mailbox create and remove talk to the configured panel adapter. Send history lists mail_outbox and email_log rows for this account. Stored status is shown as recorded. Empty stays empty. This desk does not invent sends or claim delivery without a stored provider result.',
  }

  if (customerServicesPayloadLeaksSecret(payload) || /"password_hash"\s*:/i.test(JSON.stringify(payload))) {
    return NextResponse.json({ error: 'Could not load the email desk.' }, { status: 500 })
  }

  return NextResponse.json(payload)
}
