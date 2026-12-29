/**
 * Staff services editor situations.
 * Optional fields stay hidden until the record or the operator needs them.
 */

import { isLaunchableConsoleUrl } from '@/lib/console/guacamole'
import { asText, isDomainServiceRecord } from '@/lib/portal/serviceDetail'

export type ServiceDeskKind = 'domain' | 'email' | 'compute'

export function serviceDeskKind(service: Record<string, unknown>): ServiceDeskKind {
  if (isDomainServiceRecord(service)) return 'domain'
  const planId = asText(service.plan_id).toLowerCase()
  const planName = asText(service.plan_name).toLowerCase()
  const tier = asText(service.tier).toLowerCase()
  if (planId.startsWith('email-') || tier === 'email' || planName.includes('email')) return 'email'
  return 'compute'
}

export function serviceDeskSituation(service: Record<string, unknown>) {
  const kind = serviceDeskKind(service)
  const email = asText(service.customer_email)
  const needsCustomer = !email.includes('@')
  const credentialPending = Boolean(service.credential_pending)
  const registrarStatus = asText(service.registrar_status)
  const status = asText(service.status)
  const needsRegistration = kind === 'domain' && !registrarStatus
  const needsCredentials = kind !== 'domain' && credentialPending
  const nextAction = needsCustomer
    ? 'Attach the customer before delivery.'
    : needsRegistration
      ? 'Register or sync this domain.'
      : needsCredentials
        ? 'Deliver credentials when the host is ready.'
        : status === 'suspended'
          ? 'This service is suspended.'
          : 'Ready for routine maintenance.'

  return {
    kind,
    needsCustomer,
    needsCredentials,
    needsRegistration,
    suspended: status === 'suspended',
    showOs: kind === 'compute',
    showHostLogin: kind !== 'domain',
    showPower: kind === 'compute',
    hasIpv4: Boolean(asText(service.ip_address)),
    hasIpv6: Boolean(asText(service.ipv6_address)),
    hasPanel: Boolean(asText(service.control_panel_url)),
    hasConsole: isLaunchableConsoleUrl(service.web_console_url),
    nextAction,
  }
}
