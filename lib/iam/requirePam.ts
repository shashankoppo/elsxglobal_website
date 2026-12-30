import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { pamGrantAllows } from '@/lib/iam/evaluate';
import { PAM_REQUIRED_ACTIONS } from '@/lib/iam/catalog';
import type { AdminRole } from '@/lib/billing/adminPrivilege';

/** Non-master staff need a live grant for the named PAM action. Master is standing privilege. */
export async function denyUnlessPamGrant(
  admin: SupabaseClient,
  opts: { role: AdminRole | string | undefined; userId: string | null | undefined; action: string }
): Promise<NextResponse | null> {
  if (opts.role === 'master') return null;
  if (!PAM_REQUIRED_ACTIONS.has(opts.action)) return null;
  if (!opts.userId) {
    return NextResponse.json({ error: 'Privileged access required' }, { status: 403 });
  }
  const { data: grants } = await admin
    .from('pam_grants')
    .select('action, status, expires_at')
    .eq('user_id', opts.userId)
    .eq('action', opts.action)
    .eq('status', 'active');
  const live = (grants || []).map((g: { action: string; status: string; expires_at: string }) => ({
    action: g.action,
    status: g.status,
    expiresAt: g.expires_at,
  }));
  if (!pamGrantAllows(live, opts.action)) {
    return NextResponse.json(
      { error: 'Privileged access required. Ask a master admin for a time-boxed PAM grant for this action.' },
      { status: 403 }
    );
  }
  return null;
}
