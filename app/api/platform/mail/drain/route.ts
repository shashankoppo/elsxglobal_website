export const dynamic = 'force-dynamic';

/**
 * POST /api/platform/mail/drain
 * Retry due outbox messages. Auth: x-admin-secret (cron) or staff session.
 */

import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import crypto from 'crypto';
import { ok, err } from '@/lib/core/api-response';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { drainMailOutbox } from '@/lib/mail/outbox';

function timingSafeSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://api-gw:8000';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anonKey) {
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
    try {
      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal.data?.nextLevel === 'aal2' && aal.data?.currentLevel !== 'aal2') {
        return err('UNAUTHORIZED', 'Authenticator verification required', { status: 401 });
      }
    } catch {
      /* AAL probe failure does not invent a session */
    }
    authorized = true;
  }

  const result = await drainMailOutbox(50);
  return ok({
    ...result,
    message:
      result.scanned === 0
        ? 'No mail waiting in the outbox'
        : `Drained ${result.scanned}: ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped`,
  });
}
