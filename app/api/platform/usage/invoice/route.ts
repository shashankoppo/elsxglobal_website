export const dynamic = 'force-dynamic';

/**
 * POST /api/platform/usage/invoice
 * Aggregate uninvoiced usage_records → hosting_invoices.
 * Auth: x-admin-secret (cron) or staff session.
 */

import { createClient } from '@/lib/supabase/resilientClient';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import crypto from 'crypto';
import { ok, err } from '@/lib/core/api-response';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { invoiceUnbilledUsage } from '@/lib/billing/usageInvoice';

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
    authorized = true;
  }

  let dryRun = false;
  let limit = 500;
  try {
    const body = (await request.json()) as { dryRun?: boolean; dry_run?: boolean; limit?: number };
    dryRun = Boolean(body?.dryRun || body?.dry_run);
    if (typeof body?.limit === 'number') limit = body.limit;
  } catch {
    /* empty body ok */
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const result = await invoiceUnbilledUsage(supabaseAdmin as never, { dryRun, limit });
  return ok({
    ...result,
    dryRun,
    message: dryRun
      ? `Dry-run: ${result.recordsInvoiced} rows / ${result.users} users / ${result.totalPaise} paise`
      : result.invoiceIds.length === 0
        ? 'No uninvoiced usage (honest empty)'
        : `Created ${result.invoiceIds.length} usage invoices`,
  });
}
