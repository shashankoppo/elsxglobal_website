import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import {
  runDomainControl,
  runRegistrarDns,
  requestDomainTransfer,
  listCustomerTransferRequests,
  listCustomerDomainActivity,
  type DomainControlAction,
} from '@/lib/domains/domainControl';
import { tldForDomain } from '@/lib/domains/catalog';
import { CUSTOMER_SERVICE_LIST_SELECT, CUSTOMER_SERVICE_LIST_SELECT_FALLBACK } from '@/lib/portal/customerServiceSelect';
import { isDomainService, registrarSummary } from '@/lib/domains/registrarDesk';
import { domainLifecycle, domainLifecycleLabel } from '@/lib/domains/lifecycle';
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

const ACTIONS = new Set<DomainControlAction>(['sync', 'lock', 'unlock', 'nameservers', 'email-auth-code', 'privacy-on', 'privacy-off']);
const DNS_ACTIONS = new Set(['dns-list', 'dns-add', 'dns-update', 'dns-delete']);

type ServiceRow = Record<string, unknown>;

function mergeById(rows: ServiceRow[]): ServiceRow[] {
  const map = new Map<string, ServiceRow>();
  for (const row of rows) {
    const id = String(row.id || '');
    if (id && !map.has(id)) map.set(id, row);
  }
  return Array.from(map.values());
}

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const [transfers, activity] = await Promise.all([
    listCustomerTransferRequests(auth.userId),
    listCustomerDomainActivity(auth.userId),
  ]);
  const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId);
  const seatOwnerIds = ownerIds.filter((id) => id !== auth.userId);
  const { data: memberships } = await auth.supabase
    .from('organization_members')
    .select('org_id')
    .eq('user_id', auth.userId)
    .eq('status', 'active');
  const orgIds = Array.from(new Set((memberships || []).map((row: { org_id?: string }) => row.org_id).filter(Boolean))) as string[];

  const selectDomains = async (select: string) => {
    const [own, seats, orgs] = await Promise.all([
      auth.supabase.from('hosting_services').select(select).eq('user_id', auth.userId).order('created_at', { ascending: false }).limit(100),
      seatOwnerIds.length
        ? auth.supabase.from('hosting_services').select(select).in('user_id', seatOwnerIds).order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [] as ServiceRow[], error: null }),
      orgIds.length
        ? auth.supabase.from('hosting_services').select(select).in('org_id', orgIds).order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [] as ServiceRow[], error: null }),
    ]);
    return { own, seats, orgs };
  };
  const primaryDomains = await selectDomains(CUSTOMER_SERVICE_LIST_SELECT);
  const { own, seats, orgs } = primaryDomains.own.error
    ? await selectDomains(CUSTOMER_SERVICE_LIST_SELECT_FALLBACK)
    : primaryDomains;
  if (own.error) {
    return NextResponse.json({ error: 'Your domains could not be loaded. Try again shortly.' }, { status: 503 });
  }

  const services = mergeById([
    ...((own.data || []) as unknown as ServiceRow[]),
    ...((seats.data || []) as unknown as ServiceRow[]),
    ...((orgs.data || []) as unknown as ServiceRow[]),
  ])
    .filter((row) => isDomainService(row))
    .map((row) => {
      const registrar = registrarSummary(row);
      const lifecycle = domainLifecycle({ registrarStatus: registrar?.status, expires: registrar?.expires });
      const domain = String(row.domain || row.hostname || '').toLowerCase();
      return {
        id: row.id,
        domain: row.domain || row.hostname || null,
        plan_id: row.plan_id || tldForDomain(domain)?.planId || null,
        manageable: row.user_id === auth.userId,
        plan_name: row.plan_name || null,
        status: row.status || null,
        setup_status: row.setup_status || null,
        created_at: row.created_at || null,
        issued_at: row.issued_at || row.created_at || null,
        renewal_date: row.renewal_date || row.next_renewal_at || null,
        registrar: registrar
          ? {
              status: registrar.status,
              expires: registrar.expires || null,
              locked: registrar.locked ?? null,
              privacy: registrar.privacy ?? null,
              checked_at: registrar.checked_at,
              nameservers: registrar.nameservers || [],
              message: registrar.message || null,
              provider: registrar.provider,
            }
          : null,
        lifecycle,
        lifecycleLabel: domainLifecycleLabel(lifecycle),
      };
    });

  return NextResponse.json({ transfers, services, activity });
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const limited = consumeRateLimit(`portal-domain:${auth.userId}`, { limit: 30, windowMs: 60_000 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many domain actions. Try again shortly.' }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');

  if (action === 'transfer-request') {
    const result = await requestDomainTransfer({
      userId: auth.userId,
      domain: String(body.domain || ''),
      authCode: String(body.authCode || ''),
    });
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
    return NextResponse.json({ ok: true, message: result.message });
  }

  if (!ACTIONS.has(action as DomainControlAction) && !DNS_ACTIONS.has(action)) {
    return NextResponse.json({ error: 'Unknown domain action.' }, { status: 400 });
  }

  const serviceId = String(body.serviceId || '').trim();
  if (!serviceId) return NextResponse.json({ error: 'serviceId is required.' }, { status: 400 });

  if (DNS_ACTIONS.has(action)) {
    const result = await runRegistrarDns({
      serviceId,
      userId: auth.userId,
      action: action as 'dns-list' | 'dns-add' | 'dns-update' | 'dns-delete',
      recordId: String(body.recordId || ''),
      record: body.record && typeof body.record === 'object' ? body.record : {},
    });
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
    return NextResponse.json({ ok: true, message: result.message, records: result.records ?? null });
  }

  const nameservers = Array.isArray(body.nameservers)
    ? body.nameservers.map((item: unknown) => String(item || '').trim()).filter(Boolean)
    : String(body.nameservers || '')
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean);

  const result = await runDomainControl({
    serviceId,
    action: action as DomainControlAction,
    nameservers,
    actor: 'customer',
    userId: auth.userId,
  });
  if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
  return NextResponse.json({ ok: true, message: result.message, registrar: result.registrar || null });
}
