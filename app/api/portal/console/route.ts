import { requireAuth } from '@/lib/supabase/auth-helpers'
import { ok, err } from '@/lib/core/api-response'
import { listAppStates } from '@/lib/apps'
import { intersectEnabledApps } from '@/lib/portal/entitlements'
import { loadCustomerEntitlements } from '@/lib/portal/loadEntitlements'
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess'
import {
  CUSTOMER_SERVICE_LIST_SELECT,
  CUSTOMER_SERVICE_LIST_SELECT_FALLBACK,
} from '@/lib/portal/customerServiceSelect'
import {
  CLOUD_INVENTORY_SOURCES,
  nextOpsActions,
  opsConsoleLeaksSecret,
  opsHealth,
  opsTopology,
  resourceFromCloudRow,
  resourceFromService,
  type OpsResource,
} from '@/lib/portal/opsConsole'
import { normalizeUsageRow, rollupUsage } from '@/lib/usage/explorer'

export const dynamic = 'force-dynamic'

type Row = Record<string, unknown>

function asRows(value: unknown): Row[] {
  return Array.isArray(value) ? (value as Row[]) : []
}

export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  try {
    const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId)
    const owners = ownerIds.length ? ownerIds : [auth.userId]
    const usageSince = new Date()
    usageSince.setUTCDate(usageSince.getUTCDate() - 30)
    const [entitled, apps, servicesPrimary, invoices, tickets, notifications, usage] = await Promise.all([
      loadCustomerEntitlements(auth.supabase, auth.userId),
      listAppStates(auth.supabase),
      auth.supabase
        .from('hosting_services')
        .select(CUSTOMER_SERVICE_LIST_SELECT)
        .in('user_id', owners)
        .order('created_at', { ascending: false })
        .limit(100),
      auth.supabase
        .from('hosting_invoices')
        .select('id, invoice_number, status, total, currency, created_at')
        .in('user_id', owners)
        .order('created_at', { ascending: false })
        .limit(20),
      auth.supabase
        .from('support_tickets')
        .select('id, title, subject, status, created_at')
        .in('user_id', owners)
        .order('created_at', { ascending: false })
        .limit(20),
      auth.supabase
        .from('notifications')
        .select('id, title, message, href, read, created_at')
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: false })
        .limit(12),
      auth.supabase
        .from('usage_records')
        .select('id, product_type, amount_paise, quantity, unit, unit_price_paise, invoiced, created_at, billing_period_start, billing_period_end, service_id')
        .in('user_id', owners)
        .gte('created_at', usageSince.toISOString())
        .order('created_at', { ascending: false })
        .limit(500),
    ])

    const servicesRes = servicesPrimary.error
      ? await auth.supabase
          .from('hosting_services')
          .select(CUSTOMER_SERVICE_LIST_SELECT_FALLBACK)
          .in('user_id', owners)
          .order('created_at', { ascending: false })
          .limit(100)
      : servicesPrimary
    if (servicesRes.error) {
      return err('CONSOLE_LOAD_FAILED', 'Console inventory could not be loaded.', { status: 500 })
    }

    const allowed = intersectEnabledApps(
      apps.filter((app) => app.enabled).map((app) => app.id),
      entitled,
    )
    const resources: OpsResource[] = asRows(servicesRes.data)
      .map((row) => resourceFromService(row))
      .filter((row): row is OpsResource => Boolean(row))

    const cloudSources = CLOUD_INVENTORY_SOURCES.filter((source) => allowed.has(source.appId))
    const cloudResults = await Promise.all(
      cloudSources.map(async (source) => {
        const result = await auth.supabase
          .from(source.table)
          .select(source.select)
          .in(source.ownerColumn, owners)
          .limit(50)
        if (result.error) return [] as OpsResource[]
        return asRows(result.data)
          .map((row) => resourceFromCloudRow(source, row))
          .filter((row): row is OpsResource => Boolean(row))
      }),
    )
    for (const rows of cloudResults) resources.push(...rows)

    if (allowed.has('ai')) {
      const keys = await auth.supabase
        .from('api_keys')
        .select('id, name, key_prefix, last_used_at')
        .in('user_id', owners)
        .limit(20)
      for (const row of asRows(keys.data)) {
        const id = String(row.id || '')
        if (!id) continue
        resources.push({
          id: `ai:${id}`,
          kind: 'ai',
          group: 'AI',
          name: String(row.name || row.key_prefix || id),
          status: row.last_used_at ? 'used' : 'recorded',
          href: '/portal/cloud/ai',
        })
      }
    }

    const invoiceRows = asRows(invoices.data).map((row) => ({
      id: String(row.id || ''),
      number: String(row.invoice_number || row.id || ''),
      status: String(row.status || ''),
      total: row.total ?? null,
      currency: String(row.currency || 'INR'),
      createdAt: String(row.created_at || ''),
    }))
    const ticketRows = asRows(tickets.data).map((row) => ({
      id: String(row.id || ''),
      title: String(row.title || row.subject || 'Ticket'),
      status: String(row.status || ''),
      createdAt: String(row.created_at || ''),
    }))
    const notificationRows = asRows(notifications.data).map((row) => ({
      id: String(row.id || ''),
      title: String(row.title || 'Notice'),
      href: String(row.href || '/portal/notifications'),
      read: Boolean(row.read),
    }))

    const unpaidInvoices = invoiceRows.filter((row) => !['paid', 'settled', 'cancelled'].includes(row.status.toLowerCase())).length
    const openTickets = ticketRows.filter((row) => ['open', 'pending', 'in_progress'].includes(row.status.toLowerCase())).length
    const pendingServices = resources.filter(
      (row) => ['compute', 'domain', 'email'].includes(row.kind) && /pending|provisioning|awaiting/.test(row.status),
    ).length

    const usageRows = usage.error
      ? []
      : asRows(usage.data)
          .map((row) => normalizeUsageRow(row))
          .filter((row): row is NonNullable<typeof row> => Boolean(row))
    const usageRollup = rollupUsage(usageRows)

    const payload = {
      resources,
      desks: apps
        .filter((app) => allowed.has(app.id) && app.manageHref && !String(app.manageHref).startsWith('/admin'))
        .map((app) => ({ id: app.id, name: app.name, href: app.manageHref as string })),
      invoices: invoiceRows,
      tickets: ticketRows,
      notifications: notificationRows,
      nextActions: nextOpsActions({ resources, unpaidInvoices, openTickets, pendingServices }),
      entitled: Array.from(allowed),
      health: opsHealth(resources),
      topology: opsTopology(resources).slice(0, 12),
      usage: {
        available: !usage.error,
        days: 30,
        recordCount: usageRollup.record_count,
        totalPaise: usageRollup.total_paise,
        uninvoicedPaise: usageRollup.uninvoiced_paise,
        products: usageRollup.products.map((row) => ({
          productType: row.product_type,
          label: row.label,
          records: row.records,
          amountPaise: row.amount_paise,
          coverage: row.coverage,
        })),
      },
    }
    if (opsConsoleLeaksSecret(payload)) {
      return err('CONSOLE_LOAD_FAILED', 'Console inventory could not be loaded.', { status: 500 })
    }
    return ok(payload)
  } catch {
    return err('CONSOLE_LOAD_FAILED', 'Console inventory could not be loaded.', { status: 500 })
  }
}
