import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { resolveAdminRoleFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { bindingIsLive, customerSelfBinding, pamGrantAllows } from '@/lib/iam/evaluate';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const user = data.user;
  try {
    const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.nextLevel === 'aal2' && aal.data?.currentLevel !== 'aal2') {
      return NextResponse.json({ error: 'Authenticator verification required' }, { status: 401 });
    }
  } catch {
    /* AAL probe failure does not invent a session */
  }
  const [{ data: bindings }, { data: grants }] = await Promise.all([
    supabase.from('iam_bindings').select('entity_type, entity_id, role, expires_at').eq('user_id', user.id),
    supabase.from('pam_grants').select('id, action, status, expires_at, reason').eq('user_id', user.id),
  ]);

  const self = customerSelfBinding(user.id);
  return NextResponse.json({
    userId: user.id,
    email: user.email,
    staffRole: resolveAdminRoleFromAppMetadata(user),
    entities: [
      { entityType: self.entityType, entityId: self.entityId, role: self.role, source: 'self' },
      ...((bindings || [])
        .filter((b) => bindingIsLive({ entityType: b.entity_type, entityId: b.entity_id, role: b.role, expiresAt: b.expires_at }))
        .map((b) => ({
        entityType: b.entity_type,
        entityId: b.entity_id,
        role: b.role,
        expiresAt: b.expires_at,
        source: 'binding',
      }))),
    ],
    pamGrants: (grants || []).filter((g) =>
      pamGrantAllows(
        [{ action: String(g.action || ''), status: String(g.status || ''), expiresAt: String(g.expires_at || '') }],
        String(g.action || '')
      )
    ),
  });
}
