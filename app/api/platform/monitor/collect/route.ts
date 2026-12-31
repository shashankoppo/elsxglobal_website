export const dynamic = 'force-dynamic';

/**
 * POST /api/platform/monitor/collect
 * Run ecosystem monitors and notify staff when a check is down.
 */

import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import crypto from 'crypto';
import { ok, err } from '@/lib/core/api-response';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { collectEcosystemMonitors, summarizeEcosystem } from '@/lib/health/ecosystem';
import { collectHealthSnapshot } from '@/lib/health/snapshot';
import { notifyUser } from '@/lib/notifications/notify';
import { createClient } from '@/lib/supabase/resilientClient';

function timingSafeSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

let lastStaffNoticeAt = 0;
let lastStaffNoticeKey = '';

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

  const [health, monitors] = await Promise.all([
    collectHealthSnapshot({ heal: false }),
    collectEcosystemMonitors(),
  ]);
  const summary = summarizeEcosystem(monitors);
  const flagged = monitors.filter((row) => row.status === 'outage' || row.status === 'degraded');
  if (health.body.status !== 'healthy') {
    flagged.unshift({
      id: 'app-health',
      name: 'Application health',
      group: 'services',
      status: health.httpStatus === 200 ? 'degraded' : 'outage',
      latencyMs: health.body.database.latencyMs >= 0 ? health.body.database.latencyMs : null,
      detail: `${health.body.status}; auth ${health.body.auth.status}; database ${health.body.database.status}`,
      live: true,
    });
  }

  let notified = 0;
  if (flagged.length) {
    const key = flagged.map((row) => `${row.id}:${row.status}`).join('|');
    const now = Date.now();
    if (key !== lastStaffNoticeKey || now - lastStaffNoticeAt > 15 * 60 * 1000) {
      const supabaseAdmin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
      const { data: staff } = await supabaseAdmin.from('admin_users').select('user_id').limit(50);
      const message = flagged.slice(0, 8).map((row) => `${row.name}: ${row.detail}`).join('; ');
      for (const row of staff || []) {
        const userId = String((row as { user_id?: string }).user_id || '');
        if (!userId) continue;
        await notifyUser({
          userId,
          type: 'system',
          title: 'Ecosystem monitor found a failure',
          message,
          severity: 'warn',
          href: '/admin/ops/',
          relatedType: 'ecosystem_monitor',
          relatedId: key.slice(0, 80),
        });
        notified += 1;
      }
      lastStaffNoticeAt = now;
      lastStaffNoticeKey = key;
    }
  }

  return ok({
    ...summary,
    health: { status: health.body.status, auth: health.body.auth.status, database: health.body.database.status },
    flagged: flagged.length,
    notified,
  });
}

export async function GET(request: Request) {
  return POST(request);
}
