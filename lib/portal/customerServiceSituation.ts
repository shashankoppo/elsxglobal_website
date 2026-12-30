/**
 * Customer Manage System situations.
 * Optional controls stay hidden until the record needs them.
 */

import { asText } from '@/lib/portal/serviceDetail'
import {
  serviceProductDeskForKind,
  serviceProductKind,
  type ServiceProductKind,
} from '@/lib/portal/serviceProductDesk'

export type CustomerServiceKind = ServiceProductKind

export function customerServiceKind(service: {
  tier?: string | null
  planId?: string | null
  planName?: string | null
  plan_id?: string | null
  plan_name?: string | null
}): CustomerServiceKind {
  return serviceProductKind(service)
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
  const flags = serviceProductDeskForKind(kind)
  const status = asText(input.status).toLowerCase()
  const pending =
    input.credentialState === 'awaiting_payment' ||
    (flags.usesHostLogin && (
      input.credentialState === 'awaiting_credentials' ||
      status === 'pending_provisioning' ||
      status === 'provisioning'
    ))
  const suspended = status === 'suspended'
  const hasHost = Boolean(asText(input.hostname) || asText(input.domain))
  const delivered = Boolean(input.credentialsDelivered)
  const nextAction = suspended
    ? 'This service is suspended. Open support if you need it restored.'
    : pending
      ? flags.usesHostLogin
        ? 'Waiting for staff to finish setup and deliver access.'
        : 'Waiting for staff to finish setup. Open the product desk when the plan is active.'
      : kind === 'domain'
        ? 'Manage registration, nameservers, and lock from this page.'
        : kind === 'email'
          ? delivered
            ? 'Create or remove mailboxes from the email desk after the domain is saved.'
            : 'Mailbox tools open after credentials are delivered.'
          : flags.usesServerConsole
            ? delivered
              ? 'Open the console or copy SSH, then use extra host tools only if you need them.'
              : 'Credentials appear here after staff delivery.'
            : flags.usesPanel
              ? delivered
                ? 'Open the panel login, then manage mailboxes and DNS for this site.'
                : 'Panel access appears after staff delivery.'
              : `Open the ${flags.label} desk to operate this product.`

  return {
    kind,
    pending,
    suspended,
    nextAction,
    deskHref: flags.portalHref,
    deskLabel: flags.label,
    showRegistrar: kind === 'domain',
    showServerAccess: flags.usesHostLogin,
    showConsole: flags.usesServerConsole,
    showPower: flags.usesPower,
    showTelemetry: flags.usesServerConsole,
    showHostTools: flags.usesServerConsole && delivered,
    showMailboxes: (kind === 'email' || kind === 'hosting' || kind === 'wordpress' || kind === 'compute') && hasHost && delivered,
    showDns: kind !== 'domain' ? hasHost && delivered && (flags.usesHostLogin || kind === 'dns') : hasHost,
    showCertificate: (kind === 'ssl' || ((kind === 'hosting' || kind === 'wordpress' || kind === 'compute') && hasHost && delivered)),
    showAssignedIp: kind === 'static_ip' || kind === 'compute',
    compactIdentity: true,
  }
}
