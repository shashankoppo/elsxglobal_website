/**
 * Staff services editor situations.
 * Optional fields stay hidden until the record or the operator needs them.
 */

import { isLaunchableConsoleUrl } from '@/lib/console/guacamole'
import { asText } from '@/lib/portal/serviceDetail'
import {
  serviceProductDesk,
  serviceProductKind,
  type ServiceProductKind,
} from '@/lib/portal/serviceProductDesk'

export type ServiceDeskKind = ServiceProductKind

export function serviceDeskKind(service: Record<string, unknown>): ServiceDeskKind {
  return serviceProductKind({
    tier: asText(service.tier),
    plan_id: asText(service.plan_id),
    plan_name: asText(service.plan_name),
  })
}

export function serviceDeskSituation(service: Record<string, unknown>) {
  const kind = serviceDeskKind(service)
  const desk = serviceProductDesk({
    id: asText(service.id),
    plan_id: asText(service.plan_id),
    plan_name: asText(service.plan_name),
    tier: asText(service.tier),
  })
  const email = asText(service.customer_email)
  const needsCustomer = !email.includes('@')
  const credentialPending = Boolean(service.credential_pending)
  const registrarStatus = asText(service.registrar_status)
  const status = asText(service.status)
  const needsRegistration = kind === 'domain' && !registrarStatus
  const needsCredentials = desk.usesHostLogin && credentialPending
  const nextAction = needsCustomer
    ? 'Attach the customer before delivery.'
    : needsRegistration
      ? 'Register or sync this domain.'
      : needsCredentials
        ? 'Deliver credentials when the host is ready.'
        : status === 'suspended'
          ? 'This service is suspended.'
          : desk.usesServerConsole
            ? 'Ready for routine maintenance.'
            : `Operate this product from ${desk.adminHref.replace(/\/$/, '')}.`

  return {
    kind,
    desk,
    needsCustomer,
    needsCredentials,
    needsRegistration,
    suspended: status === 'suspended',
    showOs: desk.usesOs,
    showHostLogin: desk.usesHostLogin,
    showPower: desk.usesPower,
    hasIpv4: Boolean(asText(service.ip_address)),
    hasIpv6: Boolean(asText(service.ipv6_address)),
    hasPanel: Boolean(asText(service.control_panel_url)),
    hasConsole: isLaunchableConsoleUrl(service.web_console_url),
    nextAction,
  }
}
