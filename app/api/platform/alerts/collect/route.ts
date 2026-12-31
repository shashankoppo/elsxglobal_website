export const dynamic = 'force-dynamic';

/**
 * POST /api/platform/alerts/collect
 * Evaluate enabled portal alert rules for every account that has one.
 * Auth: x-admin-secret (cron) or staff session.
 */

import { createClient } from '@/lib/supabase/resilientClient';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import crypto from 'crypto';
import { ok, err } from '@/lib/core/api-response';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { evaluateAlertRulesForUser } from '@/lib/alerts';

function timingSafeSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'http://api-gw:8000';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !serviceKey || !anonKey) {
    return err('CONFIG', 'Server configuration error', { status: 500 });
  }

  let authorized = timingSafeSecret(request.headers.get('x-admin-secret'), process.env.ADMIN_SECRET);

  if (!authorized) {
    const cookieStore = cookies();
    const supabase = createServerClient(supabaseUrl, anonKey, {
      cookieOptions: { name: 'elsxglobal-auth-token' },
      cookies: { getAll: () => cookieStore.getAll() },
    });
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || !isStaffAdminFromAppMetadata(data.user)) {
      return err('FORBIDDEN', 'Staff admin or admin secret required', { status: 403 });
    }
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const { data, error } = await supabaseAdmin
    .from('portal_alert_rules')
    .select('user_id')
    .eq('enabled', true)
    .limit(2000);

  if (error) {
    return err('ALERTS', 'Alert rules could not be listed for evaluation.', { status: 503 });
  }

  const userIds = Array.from(new Set((data || []).map((row) => String(row.user_id || '')).filter(Boolean)));
  const totals = { users: userIds.length, evaluated: 0, fired: 0, skipped: 0, unavailable: 0 };

  for (const userId of userIds) {
    const result = await evaluateAlertRulesForUser(supabaseAdmin, userId, null);
    totals.evaluated += result.evaluated;
    totals.fired += result.fired;
    totals.skipped += result.skipped;
    if (result.unavailable) totals.unavailable += 1;
  }

  const { collectEcosystemMonitors, summarizeEcosystem } = await import('@/lib/health/ecosystem');
  const ecosystem = summarizeEcosystem(await collectEcosystemMonitors());

  return ok({ ...totals, ecosystem: { overall: ecosystem.overall, outageCount: ecosystem.outageCount, degradedCount: ecosystem.degradedCount } });
}
