import { createClient } from '@/lib/supabase/resilientClient'
import { getGuacamolePublicUrl } from '@/lib/console/guacamole'
import { emitMailEvent } from '@/lib/mail/send'

export type ProvisioningCompleteInput = {
  to?: string | null
  userId?: string | null
  serviceId: string
  orderId?: string | null
  planName?: string | null
  hostname?: string | null
  ipAddress?: string | null
  username?: string | null
  sshPort?: number | null
  webConsoleUrl?: string | null
  controlPanelUrl?: string | null
}

async function emailForUser(userId: string): Promise<string> {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return ''
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data } = await admin.auth.admin.getUserById(userId)
  return data.user?.email || ''
}

/** Customer mail when provisioning finishes, automatic or manual, with or without a static IP. */
export async function mailProvisioningComplete(input: ProvisioningCompleteInput): Promise<void> {
  const to = (input.to || '').trim() || (input.userId ? await emailForUser(input.userId) : '')
  if (!to) return
  const consoleUrl = input.webConsoleUrl || getGuacamolePublicUrl()
  await emitMailEvent('credentials_delivered', {
    to,
    serviceId: input.serviceId,
    orderId: input.orderId || '',
    planName: input.planName || 'VaultHost service',
    hostname: input.hostname || '',
    ipAddress: input.ipAddress || null,
    username: input.username || null,
    sshPort: input.sshPort || null,
    webConsoleUrl: consoleUrl,
    guacamoleUrl: consoleUrl,
    controlPanelUrl: input.controlPanelUrl || null,
  })
  if (input.userId) {
    const { notifyUser } = await import('@/lib/notifications')
    void notifyUser({
      userId: input.userId,
      type: 'billing',
      title: 'Provisioning complete',
      message: `${input.planName || 'Your server'} is ready. Guacamole and any saved address are in the portal.`,
      severity: 'success',
      href: `/portal/service/${input.serviceId}`,
      relatedType: 'service',
      relatedId: input.serviceId,
    })
  }
}
