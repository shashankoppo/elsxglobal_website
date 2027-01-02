export const dynamic = 'force-dynamic';

import crypto from 'crypto';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { ok, err } from '@/lib/core/api-response';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { runDnsCollect } from '@/lib/dns/collect';

function timingSafeSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://api-gw:8000';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let authorized = timingSafeSecret(request.headers.get('x-admin-secret'), process.env.ADMIN_SECRET);

  if (!authorized) {
    if (!anonKey) return err('FORBIDDEN', 'Staff admin or admin secret required', { status: 403 });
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

  try {
    const result = await runDnsCollect();
    return ok(result);
  } catch {
    return err('INTERNAL_ERROR', 'DNS collection could not be completed.', { status: 500 });
  }
}
