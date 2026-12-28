/**
 * W1.4 — low-risk read-only / reporting admin actions moved out of route.ts.
 * Logic copied verbatim; no behavior changes.
 */
import { NextResponse } from 'next/server';
import type { AdminActionHandler } from '@/lib/admin/actions/types';

export const getTickets: AdminActionHandler = async ({ supabaseAdmin, payload, resilientList }) => {
  const { normalizeTicket, ticketMatchesQuery } = await import('@/lib/support/tickets');
  const { parseListQuery } = await import('@/lib/admin/listQuery');
  const query = parseListQuery(payload, { limit: 200 });
  const limit = query.q || query.status !== 'all' ? 500 : query.limit;
  let data: unknown[] = [];
  try {
    const { ilikeOr } = await import('@/lib/admin/listQuery');
    const { isUuidLike } = await import('@/lib/admin/ops-search');
    let db = supabaseAdmin.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(limit);
    if (query.status !== 'all') db = db.eq('status', query.status);
    if (query.q && isUuidLike(query.q)) db = db.or(`id.eq.${query.q},user_id.eq.${query.q}`);
    else if (query.q) db = db.or(ilikeOr(['subject', 'user_email', 'status', 'assigned_to', 'priority'], query.q));
    const listed = await db;
    if (listed.error) throw listed.error;
    data = listed.data || [];
  } catch {
    data = await resilientList(supabaseAdmin, 'support_tickets', 'created_at', false, limit);
  }
  let tickets = (Array.isArray(data) ? data : []).map((row) =>
    normalizeTicket((row || {}) as Record<string, unknown>)
  );
  if (query.q) tickets = tickets.filter((ticket) => ticketMatchesQuery(ticket, query.q));
  if (query.status !== 'all') tickets = tickets.filter((ticket) => ticket.status === query.status);
  return NextResponse.json({ data: tickets, meta: { q: query.q, status: query.status, count: tickets.length } });
};

export const listSupportMacros: AdminActionHandler = async ({ supabaseAdmin }) => {
  const { listSupportMacros: list } = await import('@/lib/support/macros');
  const macros = await list(supabaseAdmin, { includeInactive: true });
  return NextResponse.json({ macros });
};

export const getLeads: AdminActionHandler = async ({ supabaseAdmin, payload, resilientList }) => {
  const { parseListQuery, ilikeOr, haystackMatch } = await import('@/lib/admin/listQuery');
  const { isUuidLike } = await import('@/lib/admin/ops-search');
  const query = parseListQuery(payload, { limit: 200 });
  if (!query.q && query.status === 'all') {
    const data = await resilientList(supabaseAdmin, 'leads', 'created_at', false, query.limit);
    return NextResponse.json({ data, meta: { q: query.q, status: query.status, count: data.length } });
  }
  let db = supabaseAdmin.from('leads').select('*').order('created_at', { ascending: false }).limit(query.q || query.status !== 'all' ? 500 : query.limit);
  if (query.status !== 'all') db = db.eq('status', query.status);
  if (query.q && isUuidLike(query.q)) db = db.eq('id', query.q);
  else if (query.q) db = db.or(ilikeOr(['full_name', 'work_email', 'company', 'intent', 'status'], query.q));
  const listed = await db;
  if (listed.error) {
    const fallback = await resilientList(supabaseAdmin, 'leads', 'created_at', false, 500);
    const data = (fallback as Record<string, unknown>[]).filter((row) => {
      if (query.status !== 'all' && String(row.status || 'new') !== query.status) return false;
      return haystackMatch(row, query.q, ['id', 'full_name', 'work_email', 'company', 'intent', 'status']);
    });
    return NextResponse.json({ data, meta: { q: query.q, status: query.status, count: data.length } });
  }
  const data = ((listed.data || []) as Record<string, unknown>[]).filter((row) =>
    haystackMatch(row, query.q, ['id', 'full_name', 'work_email', 'company', 'intent', 'status'])
  );
  return NextResponse.json({ data, meta: { q: query.q, status: query.status, count: data.length } });
};

export const listSalesQuotes: AdminActionHandler = async ({ supabaseAdmin, payload }) => {
  const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
  const query = parseListQuery(payload, { limit: 200 });
  const { ilikeOr } = await import('@/lib/admin/listQuery');
  const { isUuidLike } = await import('@/lib/admin/ops-search');
  let db = supabaseAdmin
    .from('sales_quotes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(query.q || query.status !== 'all' ? 400 : query.limit);
  if (query.status !== 'all') db = db.eq('status', query.status);
  if (query.q && isUuidLike(query.q)) db = db.or(`id.eq.${query.q},lead_id.eq.${query.q},user_id.eq.${query.q}`);
  else if (query.q) db = db.or(ilikeOr(['quote_number', 'plan_id', 'status', 'notes', 'customer_email', 'customer_name'], query.q));
  const { data, error } = await db;
  if (error) return NextResponse.json({ error: 'Unable to list quotes' }, { status: 500 });
  const quotes = (data || []).filter((row: Record<string, unknown>) =>
    haystackMatch(row, query.q, ['quote_number', 'plan_id', 'status', 'notes', 'customer_email', 'customer_name', 'lead_id', 'user_id', 'id'])
  );
  return NextResponse.json({ ok: true, quotes, meta: { q: query.q, status: query.status, count: quotes.length } });
};

export const marketplaceListListings: AdminActionHandler = async ({ supabaseAdmin, payload }) => {
  const { data, error } = await supabaseAdmin
    .from('marketplace_listings')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(Number(payload.limit || 100));
  if (error) {
    const { listSeedListings } = await import('@/lib/marketplace');
    return NextResponse.json({ ok: true, listings: listSeedListings({ includeRoadmap: true }) });
  }
  return NextResponse.json({ ok: true, listings: data || [] });
};

export const ossListIntegrations: AdminActionHandler = async ({ supabaseAdmin }) => {
  const { data, error } = await supabaseAdmin
    .from('oss_integrations')
    .select(
      'id, provider, name, base_url, status, auth_mode, username, last_health_at, last_health_ok, last_health_detail, updated_at'
    )
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: 'Unable to list OSS integrations' }, { status: 500 });
  return NextResponse.json({ ok: true, integrations: data || [] });
};

export const listDealRooms: AdminActionHandler = async ({ supabaseAdmin, payload }) => {
  const { data, error } = await supabaseAdmin
    .from('deal_rooms')
    .select('id, title, kind, status, owner_user_id, nda_required, oss_provider, created_at, updated_at')
    .order('updated_at', { ascending: false })
    .limit(Number(payload.limit || 100));
  if (error) return NextResponse.json({ error: 'Unable to list deal rooms' }, { status: 500 });
  return NextResponse.json({ ok: true, rooms: data || [] });
};

export const listReferralRewards: AdminActionHandler = async ({ supabaseAdmin, payload }) => {
  const limit = Number(payload.limit || 100);
  const [rewardsRes, codesRes, attrRes] = await Promise.all([
    supabaseAdmin.from('referral_rewards').select('*').order('created_at', { ascending: false }).limit(limit),
    supabaseAdmin.from('referral_codes').select('*').order('created_at', { ascending: false }).limit(limit),
    supabaseAdmin.from('referral_attributions').select('*').order('created_at', { ascending: false }).limit(limit),
  ]);
  if (rewardsRes.error && codesRes.error) {
    return NextResponse.json({ error: 'Unable to list referral rewards' }, { status: 500 });
  }
  return NextResponse.json({
    ok: true,
    rewards: rewardsRes.data || [],
    codes: codesRes.data || [],
    attributions: attrRes.data || [],
  });
};

export const getActivityLog: AdminActionHandler = async ({
  supabaseAdmin,
  payload,
  isPostgrestUnavailable,
  healPostgrestSchema,
}) => {
  const limit = Math.min(Number(payload.limit) || 100, 200);
  const typeFilter = payload.type ? String(payload.type) : null;
  const serviceId = payload.serviceId ? String(payload.serviceId).trim() : '';
  let query = supabaseAdmin
    .from('admin_activity_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(serviceId ? 200 : limit);
  if (typeFilter) query = query.eq('type', typeFilter);
  const { data, error } = await query;
  if (error && isPostgrestUnavailable(error)) {
    healPostgrestSchema().catch(() => {});
    return NextResponse.json({ data: [] });
  }
  if (error) throw error;
  const rows = Array.isArray(data) ? data : [];
  const filtered = serviceId
    ? rows.filter((row: { metadata?: Record<string, unknown> | null; description?: string | null }) => {
        const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
        return String(meta.serviceId || meta.service_id || '') === serviceId
          || String(row.description || '').includes(serviceId);
      }).slice(0, limit)
    : rows;
  return NextResponse.json({ data: filtered });
};

export const getEmailLog: AdminActionHandler = async ({ supabaseAdmin }) => {
  const { data } = await supabaseAdmin
    .from('email_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  const { data: outbox } = await supabaseAdmin
    .from('mail_outbox')
    .select('id, recipient, subject, template, status, attempts, last_error, next_attempt_at, created_at, sent_at')
    .order('created_at', { ascending: false })
    .limit(200);
  const { data: suppressions } = await supabaseAdmin
    .from('mail_suppressions')
    .select('email, reason, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  const { MAIL_EVENTS } = await import('@/lib/mail/events');
  const { resolveMailTransportReady } = await import('@/lib/mail/transport');
  const { loadPlatformControls } = await import('@/lib/platform/controls');
  const controls = await loadPlatformControls();
  const smtpEnv = Boolean((process.env.SMTP_HOST || '').trim());
  const resendEnv = Boolean((process.env.RESEND_API_KEY || '').trim());
  const smtpControls = Boolean((controls.smtp_host || '').trim());
  const ready = await resolveMailTransportReady();
  const rows = outbox || [];
  const { data: mailboxes } = await supabaseAdmin
    .from('email_accounts')
    .select('id, user_id, domain, local_part, forward_to, storage_quota_mb, storage_used_mb, status, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  const { data: settings } = await supabaseAdmin
    .from('provisioning_settings')
    .select('default_shared_adapter')
    .eq('id', 1)
    .maybeSingle();
  const adapterId = String((settings as { default_shared_adapter?: string } | null)?.default_shared_adapter || '').trim();
  return NextResponse.json({
    data: data || [],
    outbox: rows,
    suppressions: suppressions || [],
    mailboxes: mailboxes || [],
    templates: Object.values(MAIL_EVENTS).map((event) => ({
      id: event.id,
      trigger: event.trigger,
      audience: event.audience,
      required: event.required,
    })),
    mail: {
      appTransportReady: ready,
      smtpHostSet: smtpEnv || smtpControls,
      resendSet: resendEnv,
      queued: rows.filter((r: { status?: string }) => r.status === 'queued' || r.status === 'failed').length,
      dead: rows.filter((r: { status?: string }) => r.status === 'dead').length,
      mailboxAdapter: adapterId || 'unconfigured',
      mailboxCount: (mailboxes || []).length,
      authServiceNote:
        'Signup / magic-link / recovery mail requires the same SMTP_* on the Coolify auth service, not only the app.',
      configureHref: '/admin/settings-platform/',
    },
  });
};
