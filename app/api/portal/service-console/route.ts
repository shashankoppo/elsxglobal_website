import { requireAuth } from '@/lib/supabase/auth-helpers'
import { resolveServiceConsole } from '@/lib/console/guacamole'
import { resolveAccessFields } from '@/lib/console/accessFields'
import { ok, err } from '@/lib/core/api-response'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const serviceId = new URL(request.url).searchParams.get('serviceId')?.trim()
  if (!serviceId) return err('VALIDATION_ERROR', 'serviceId required', { status: 400 })

  const { data: service, error } = await auth.supabase
    .from('hosting_services')
    .select('id,user_id,plan_name,web_console_url,access_endpoints,specs_json,username,password,manual_setup_notes,ip_address,ssh_port,next_renewal_at,renewal_date,os_template')
    .eq('id', serviceId)
    .maybeSingle()

  if (error) return err('SERVICE_LOAD_FAILED', 'Unable to load service', { status: 500 })
  if (!service) return err('NOT_FOUND', 'Service not found', { status: 404 })
  if (service.user_id !== auth.userId && !auth.user.isAdmin) {
    return err('FORBIDDEN', 'Access denied', { status: 403 })
  }

  const launch = resolveServiceConsole({
    web_console_url: service.web_console_url,
    access_endpoints: service.access_endpoints as Record<string, unknown> | null,
    specs_json: service.specs_json as Record<string, unknown> | null,
  })

  const access = resolveAccessFields({
    notes: service.manual_setup_notes,
    password: service.password,
  })

  return ok({
    ...launch,
    serviceName: service.plan_name || 'Service console',
    login: access.login,
    password: access.password,
    sshUser: service.username || 'root',
    sshPort: service.ssh_port || 22,
    staticIp: service.ip_address || null,
    osTemplate: service.os_template || null,
    renewsAt: service.next_renewal_at || service.renewal_date || null,
  })
}
