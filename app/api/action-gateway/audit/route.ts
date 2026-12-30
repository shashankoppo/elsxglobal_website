export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { queryAuditLogs, AuditLogFilter } from '@/lib/action-gateway/audit-logger';
import { RiskTier, TargetService } from '@/lib/action-gateway/types';
import { requireAuth, hasValidAdminSecret } from '@/lib/supabase/auth-helpers';

export async function GET(req: NextRequest) {
  try {
    const isSecretAdmin = hasValidAdminSecret(req);
    const { searchParams } = new URL(req.url);
    let effectiveTenantId = searchParams.get('tenantId') || undefined;
    let effectiveActorId = searchParams.get('actorId') || undefined;

    if (!isSecretAdmin) {
      const auth = await requireAuth();
      if (!auth.ok) return auth.response;
      // Non-admins may only query their own tenant's audit logs
      if (!auth.user.isAdmin) {
        effectiveTenantId = auth.tenantId;
      }
    }

    const targetService = (searchParams.get('targetService') as TargetService) || undefined;
    const riskTierParam = searchParams.get('riskTier');
    const riskTier = riskTierParam !== null ? (parseInt(riskTierParam, 10) as RiskTier) : undefined;
    const outcome = searchParams.get('outcome') || undefined;
    const limit = Math.min(500, searchParams.get('limit') ? parseInt(searchParams.get('limit')!, 10) : 200);

    const filter: AuditLogFilter = {
      tenantId: effectiveTenantId,
      actorId: effectiveActorId,
      targetService,
      riskTier,
      outcome,
      limit,
    };

    const logs = await queryAuditLogs(filter);
    return NextResponse.json({ logs, total: logs.length });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to query audit logs';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
