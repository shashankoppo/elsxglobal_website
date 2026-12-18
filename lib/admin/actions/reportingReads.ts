/**
 * W1.4 — low-risk read-only / reporting admin actions moved out of route.ts.
 * Logic copied verbatim; no behavior changes.
 */
import { NextResponse } from 'next/server';
import type { AdminActionHandler } from '@/lib/admin/actions/types';

export const getTickets: AdminActionHandler = async ({ supabaseAdmin, resilientList }) => {
  const data = await resilientList(supabaseAdmin, 'support_tickets', 'created_at', false, 50);
  return NextResponse.json({ data });
};

export const listSupportMacros: AdminActionHandler = async ({ supabaseAdmin }) => {
  const { listSupportMacros: list } = await import('@/lib/support/macros');
  const macros = await list(supabaseAdmin, { includeInactive: true });
  return NextResponse.json({ macros });
};

export const getLeads: AdminActionHandler = async ({ supabaseAdmin, resilientList }) => {
  const data = await resilientList(supabaseAdmin, 'leads', 'created_at', false, 100);
  return NextResponse.json({ data });
};

export const listSalesQuotes: AdminActionHandler = async ({ supabaseAdmin, payload }) => {
  const { data, error } = await supabaseAdmin
    .from('sales_quotes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Number(payload.limit || 50));
  if (error) return NextResponse.json({ error: 'Unable to list quotes' }, { status: 500 });
  return NextResponse.json({ ok: true, quotes: data || [] });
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
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(Number(payload.limit || 100));
  if (error) return NextResponse.json({ error: 'Unable to list deal rooms' }, { status: 500 });
  return NextResponse.json({ ok: true, rooms: data || [] });
};

export const listReferralRewards: AdminActionHandler = async ({ supabaseAdmin, payload }) => {
  const { data, error } = await supabaseAdmin
    .from('referral_rewards')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Number(payload.limit || 100));
  if (error) return NextResponse.json({ error: 'Unable to list referral rewards' }, { status: 500 });
  return NextResponse.json({ ok: true, rewards: data || [] });
};

export const getActivityLog: AdminActionHandler = async ({
  supabaseAdmin,
  payload,
  isPostgrestUnavailable,
  healPostgrestSchema,
}) => {
  const limit = Math.min(Number(payload.limit) || 100, 200);
  const typeFilter = payload.type ? String(payload.type) : null;
  let query = supabaseAdmin
    .from('admin_activity_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (typeFilter) query = query.eq('type', typeFilter);
  const { data, error } = await query;
  if (error && isPostgrestUnavailable(error)) {
    healPostgrestSchema().catch(() => {});
    return NextResponse.json({ data: [] });
  }
  if (error) throw error;
  return NextResponse.json({ data: data || [] });
};

export const getEmailLog: AdminActionHandler = async ({ supabaseAdmin }) => {
  const { data } = await supabaseAdmin
    .from('email_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  const { mailTransportConfigured } = await import('@/lib/mail/transport');
  const { loadPlatformControls } = await import('@/lib/platform/controls');
  const controls = await loadPlatformControls();
  const smtpEnv = Boolean((process.env.SMTP_HOST || '').trim());
  const resendEnv = Boolean((process.env.RESEND_API_KEY || '').trim());
  const smtpControls = Boolean((controls.smtp_host || '').trim());
  return NextResponse.json({
    data: data || [],
    mail: {
      appTransportReady: mailTransportConfigured() || smtpControls,
      smtpHostSet: smtpEnv || smtpControls,
      resendSet: resendEnv,
      authServiceNote:
        'Signup / magic-link / recovery mail requires the same SMTP_* on the Coolify auth service, not only the app.',
      configureHref: '/admin/settings-platform/',
    },
  });
};
