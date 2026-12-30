export const dynamic = 'force-dynamic';

/**
 * POST /api/platform/orchestration/drain
 * Reclaim stuck jobs and process a due batch. Auth: x-admin-secret or staff session.
 */

import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import crypto from 'crypto';
import { ok, err } from '@/lib/core/api-response';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { mailAdminClient } from '@/lib/mail/client';
import { processOrchestrationBatch } from '@/lib/modules/orchestration/postClaimWorker';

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

  const admin = mailAdminClient();
  if (!admin) return err('CONFIG', 'Orchestration store unavailable', { status: 503 });

  let limit = 10;
  try {
    const body = await request.json();
    limit = Math.min(Math.max(Number((body as { limit?: number }).limit || 10), 1), 25);
  } catch {
    limit = 10;
  }

  const processed = await processOrchestrationBatch(admin, limit);
  return ok({
    processed,
    message: processed === 0 ? 'No orchestration jobs were due' : `Processed ${processed} orchestration jobs`,
  });
}
