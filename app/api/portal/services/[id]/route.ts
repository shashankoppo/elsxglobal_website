import { requireAuth } from '@/lib/supabase/auth-helpers';
import { customerFacingIp } from '@/lib/platform/publicSite';
import { ok, err } from '@/lib/core/api-response';
import { resolveConsoleAccess, resolveServerAccess } from '@/lib/console/accessFields';
import { resolveServiceConsole } from '@/lib/console/guacamole';
import {
  billingCycleLabel,
  credentialState,
  credentialStateLabel,
  formatIstDate,
  isDomainServiceRecord,
  isUuid,
  planAllocation,
  serviceCapabilities,
  asText,
  type ServiceRow,
} from '@/lib/portal/serviceDetail';
import {
  CUSTOMER_SERVICE_DETAIL_SELECT,
  customerMayReceiveCredentials,
  customerOwnsService,
} from '@/lib/portal/customerServices';
import { CUSTOMER_SERVICE_DETAIL_SELECT_FALLBACK } from '@/lib/portal/customerServiceSelect';
import { selectCustomerServiceById } from '@/lib/portal/selectCustomerService';
import { resolveCustomerServiceAccess } from '@/lib/portal/serviceAccess';
import { domainLifecycle, domainLifecycleLabel } from '@/lib/domains/lifecycle';
import { loadRegistrarSettings, registrarReadiness } from '@/lib/domains/registrarDesk';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const id = String(params.id || '').trim();
  if (!isUuid(id)) return err('NOT_FOUND', 'Service not found', { status: 404 });

  const { data: service, error: serviceError } = await selectCustomerServiceById(
    auth.supabase,
    id,
    CUSTOMER_SERVICE_DETAIL_SELECT,
    CUSTOMER_SERVICE_DETAIL_SELECT_FALLBACK,
  );

  if (serviceError) {
    return err('SERVICE_LOAD_FAILED', 'This service could not be loaded.', { status: 500 });
  }

  if (service) {
    const row = service as ServiceRow;
    const access = customerOwnsService(row, auth.userId)
      ? { allowed: true, mayRead: true, mayCredentials: true }
      : await resolveCustomerServiceAccess(auth.supabase, row, auth.userId);
    if (!access.allowed || !access.mayRead) {
      return err('NOT_FOUND', 'Service not found', { status: 404 });
    }
    return ok(await assembleServiceDetail(auth.supabase, row, auth.userId, access));
  }

  const { data: order, error: orderError } = await auth.supabase
    .from('hosting_orders')
    .select('id,plan_id,plan_name,plan_tier,status,payment_status,billing_cycle,domain,server_location,total,currency,created_at')
    .eq('id', id)
    .maybeSingle();

  if (orderError) {
    return err('SERVICE_LOAD_FAILED', 'This purchase could not be loaded.', { status: 500 });
  }
  if (!order) return err('NOT_FOUND', 'Service not found', { status: 404 });

  const { data: invoices } = await auth.supabase
    .from('hosting_invoices')
    .select('id,invoice_number,status,total,currency,created_at,order_id')
    .eq('order_id', id)
    .order('created_at', { ascending: false })
    .limit(20);

  return ok({
    kind: 'order' as const,
    order: {
      id: order.id,
      planId: order.plan_id || null,
      planName: order.plan_name || 'Order',
      status: order.status || 'pending_payment',
      paymentStatus: order.payment_status || null,
      billingCycle: billingCycleLabel(order.billing_cycle),
      domain: order.domain || null,
      location: order.server_location || null,
      total: order.total ?? null,
      currency: order.currency || 'INR',
      createdAt: order.created_at || null,
      createdLabel: formatIstDate(order.created_at),
    },
    invoices: invoices || [],
    links: {
      billing: '/portal/billing',
      invoices: '/portal/invoice',
      support: '/portal/support',
      services: '/portal/service',
    },
  });
}

async function assembleServiceDetail(
  supabase: { from: (table: string) => any /* PostgREST builder — TODO: generate types */ },
  service: ServiceRow,
  callerId: string,
  grant?: { mayCredentials: boolean } | null,
) {
  const orderId = asText(service.order_id);
  const [{ data: order }, invoicesRes] = await Promise.all([
    orderId
      ? supabase
          .from('hosting_orders')
          .select('id,plan_id,plan_name,status,payment_status,billing_cycle,created_at,domain,server_location')
          .eq('id', orderId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    orderId
      ? supabase
          .from('hosting_invoices')
          .select('id,invoice_number,status,total,currency,created_at,order_id')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
  ]);

  const access = resolveServerAccess(service);
  const consoleAccess = resolveConsoleAccess(service);
  const allocation = planAllocation({
    ...service,
    plan_id: service.plan_id || order?.plan_id,
  });
  const capabilities = serviceCapabilities(service);
  const credentials = credentialState(service);
  const showSecrets = customerMayReceiveCredentials(service, callerId, grant);
  const launch = resolveServiceConsole({
    web_console_url: asText(service.web_console_url) || null,
    access_endpoints: (service.access_endpoints as Record<string, unknown> | null) || null,
    specs_json: (service.specs_json as Record<string, unknown> | null) || null,
  });
  const billingCycle = service.billing_cycle || order?.billing_cycle;
  const registrarDesk = isDomainServiceRecord(service)
    ? registrarReadiness(await loadRegistrarSettings())
    : null;

  return {
    kind: 'service' as const,
    service: {
      id: service.id,
      orderId: orderId || null,
      planId: allocation.planId || order?.plan_id || null,
      planName: allocation.planName,
      hostname: asText(service.hostname) || asText(service.domain) || null,
      domain: asText(service.domain) || null,
      status: asText(service.status) || 'unknown',
      setupStatus: asText(service.setup_status) || null,
      provisioningMode: asText(service.provisioning_mode) || 'manual',
      adapter: asText(service.adapter) || null,
      tier: asText(service.tier) || null,
      billingCycle: billingCycleLabel(billingCycle),
      createdAt: service.created_at || null,
      createdLabel: formatIstDate(service.created_at),
      issuedAt: service.issued_at || service.created_at || null,
      issuedLabel: formatIstDate(service.issued_at || service.created_at),
      renewsAt: service.next_renewal_at || service.renewal_date || null,
      renewsLabel: formatIstDate(service.next_renewal_at || service.renewal_date),
      location: asText(service.location) || asText(order?.server_location) || null,
      osTemplate: asText(service.os_template) || null,
      ipAddress: customerFacingIp(asText(service.ip_address)) || null,
      ipv6Address: customerFacingIp(asText(service.ipv6_address)) || null,
      controlPanelUrl: asText(service.control_panel_url) || null,
      sshPort: Number(service.ssh_port || 22) || 22,
      sshUser: showSecrets ? asText(service.username) || 'root' : 'root',
      sshPublicKeySaved: Boolean(asText(service.ssh_public_key)),
      allocation: {
        vcpu: allocation.vcpu,
        ram: allocation.ram,
        disk: allocation.disk,
      },
    },
    credentials: {
      state: credentials,
      label:
        isDomainServiceRecord(service) && credentials === 'not_applicable'
          ? 'Domain record; no server login'
          : isDomainServiceRecord(service) && credentials === 'awaiting_credentials'
            ? 'Waiting for registrar or staff to complete registration'
            : credentials === 'not_applicable'
              ? 'This product is operated from its desk. No server login is issued.'
              : credentialStateLabel(credentials),
      login: showSecrets ? access.login || asText(service.username) || null : null,
      password: showSecrets ? access.password || null : null,
      consoleLogin: showSecrets ? consoleAccess.login || null : null,
      consolePassword: showSecrets ? consoleAccess.password || null : null,
      notes: showSecrets ? access.remainder || null : null,
      deliveredByStaff: credentials === 'delivered',
    },
    registrarLive: registrarDesk ? registrarDesk.live : null,
    registrarMessage: registrarDesk?.message || null,
    registrar: (() => {
      const specs = service.specs_json && typeof service.specs_json === 'object'
        ? (service.specs_json as Record<string, unknown>)
        : null;
      const row = specs?.registrar && typeof specs.registrar === 'object'
        ? (specs.registrar as Record<string, unknown>)
        : null;
      if (!row) return null;
      return {
        provider: asText(row.provider) || null,
        status: asText(row.status) || null,
        expires: asText(row.expires) || null,
        message: asText(row.message) || null,
        nameservers: Array.isArray(row.nameservers) ? row.nameservers.map((item) => asText(item)).filter(Boolean) : [],
        locked: typeof row.locked === 'boolean' ? row.locked : null,
        privacy: typeof row.privacy === 'boolean' ? row.privacy : null,
        lifecycle: (() => {
          const state = domainLifecycle({ registrarStatus: asText(row.status), expires: asText(row.expires) });
          return { state, label: domainLifecycleLabel(state) };
        })(),
      };
    })(),
    console: {
      url: showSecrets ? launch.url : null,
      mode: showSecrets ? launch.mode : 'none',
      reason: showSecrets
        ? launch.reason || null
        : credentialStateLabel(credentials),
      bound: capabilities.consoleBound,
    },
    capabilities,
    order: order
      ? {
          id: order.id,
          status: order.status || null,
          paymentStatus: order.payment_status || null,
          billingCycle: billingCycleLabel(order.billing_cycle),
        }
      : null,
    invoices: invoicesRes.data || [],
    hostInventory: await loadHostInventory(supabase, service),
    links: {
      billing: '/portal/billing',
      invoices: '/portal/invoice',
      support: `/portal/support?service=${encodeURIComponent(String(service.id))}`,
      services: '/portal/service',
      console: `/portal/service/${service.id}/console`,
    },
  };
}

async function loadHostInventory(
  supabase: { from: (table: string) => any /* PostgREST builder — TODO: generate types */ },
  service: ServiceRow,
) {
  const ownerId = asText(service.user_id);
  const domain = asText(service.domain) || asText(service.hostname);
  const empty = { mailboxes: [] as Array<Record<string, unknown>>, dnsRecords: [] as Array<Record<string, unknown>>, certificates: [] as Array<Record<string, unknown>> };
  if (!ownerId) return empty;
  try {
    const [mail, certs] = await Promise.all([
      domain
        ? supabase
            .from('email_accounts')
            .select('id, domain, local_part, forward_to, storage_quota_mb, storage_used_mb, status, created_at')
            .eq('user_id', ownerId)
            .eq('domain', domain)
            .order('created_at', { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [] }),
      supabase
        .from('certificate_requests')
        .select('id, domain, status, detail, created_at')
        .eq('service_id', service.id)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);
    let dnsRecords: Array<Record<string, unknown>> = [];
    if (domain) {
      const { data: cloudZone } = await supabase
        .from('cloud_dns_zones')
        .select('id')
        .eq('tenant_id', ownerId)
        .eq('domain', domain)
        .maybeSingle();
      if (cloudZone?.id) {
        const listed = await supabase
          .from('cloud_dns_records')
          .select('id, type, name, content, ttl, priority, created_at')
          .eq('zone_id', cloudZone.id)
          .order('created_at', { ascending: false })
          .limit(50);
        dnsRecords = ((listed.data || []) as Array<Record<string, unknown>>).map((row) => ({
          ...row,
          value: row.content,
        }));
      } else {
        const { data: zone } = await supabase
          .from('dns_zones')
          .select('id')
          .eq('user_id', ownerId)
          .eq('domain', domain)
          .maybeSingle();
        if (zone?.id) {
          const listed = await supabase
            .from('dns_records')
            .select('id, type, name, value, ttl, priority, created_at')
            .eq('zone_id', zone.id)
            .order('created_at', { ascending: false })
            .limit(50);
          dnsRecords = (listed.data || []) as Array<Record<string, unknown>>;
        }
      }
    }
    return {
      mailboxes: (mail.data || []) as Array<Record<string, unknown>>,
      dnsRecords,
      certificates: (certs.data || []) as Array<Record<string, unknown>>,
    };
  } catch {
    return empty;
  }
}
