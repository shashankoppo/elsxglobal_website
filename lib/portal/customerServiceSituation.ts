/**
 * Customer Manage System situations.
 * Optional controls stay hidden until the record needs them.
 */

import { asText, isDomainServiceRecord, type ServiceRow } from '@/lib/portal/serviceDetail'

export type CustomerServiceKind = 'domain' | 'email' | 'compute'

export function customerServiceKind(service: {
  tier?: string | null
  planId?: string | null
  planName?: string | null
  plan_id?: string | null
  plan_name?: string | null
}): CustomerServiceKind {
  const row: ServiceRow = {
    tier: service.tier,
    plan_id: service.planId || service.plan_id,
    plan_name: service.planName || service.plan_name,
  }
  if (isDomainServiceRecord(row)) return 'domain'
  const planId = asText(row.plan_id).toLowerCase()
  const planName = asText(row.plan_name).toLowerCase()
  const tier = asText(row.tier).toLowerCase()
  if (planId.startsWith('email-') || tier === 'email' || /\bemail\b/.test(planName)) return 'email'
  return 'compute'
}

export function customerServiceSituation(input: {
  kind: CustomerServiceKind
  status?: string | null
  setupStatus?: string | null
  credentialState?: string | null
  hostname?: string | null
  domain?: string | null
  ipAddress?: string | null
  consoleUrl?: string | null
  credentialsDelivered?: boolean
}) {
  const kind = input.kind
  const status = asText(input.status).toLowerCase()
  const pending =
    input.credentialState === 'awaiting_credentials' ||
    input.credentialState === 'awaiting_payment' ||
    status === 'pending_provisioning' ||
    status === 'provisioning'
  const suspended = status === 'suspended'
  const hasHost = Boolean(asText(input.hostname) || asText(input.domain))
  const delivered = Boolean(input.credentialsDelivered)
  const nextAction = suspended
    ? 'This service is suspended. Open support if you need it restored.'
    : pending
      ? 'Waiting for staff to finish setup and deliver access.'
      : kind === 'domain'
        ? 'Manage registration, nameservers, and lock from this page.'
        : kind === 'email'
          ? delivered
            ? 'Create or remove mailboxes after the domain is saved.'
            : 'Mailbox tools open after credentials are delivered.'
          : delivered
            ? 'Open the console or copy SSH, then use extra host tools only if you need them.'
            : 'Credentials appear here after staff delivery.'

  return {
    kind,
    pending,
    suspended,
    nextAction,
    showRegistrar: kind === 'domain',
    showServerAccess: kind === 'compute',
    showConsole: kind === 'compute',
    showPower: kind === 'compute',
    showTelemetry: kind === 'compute',
    showHostTools: kind === 'compute' && delivered,
    showMailboxes: (kind === 'email' || kind === 'compute') && hasHost && delivered,
    showDns: kind !== 'domain' ? hasHost && delivered : hasHost,
    compactIdentity: true,
  }
}
