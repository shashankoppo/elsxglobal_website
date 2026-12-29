import { NextRequest } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import { querySiteSummary } from '@/lib/modules/analytics';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = createUserScopedClient();
    const { data: auth, error } = await session.auth.getUser();
    if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });

    const siteId = new URL(req.url).searchParams.get('site_id') || '';
    const sinceHours = Number(new URL(req.url).searchParams.get('since_hours') || 24);
    if (!/^[0-9a-f-]{36}$/i.test(siteId)) {
      return err('VALIDATION', 'site_id UUID required', { status: 400 });
    }

    const admin = createServiceClient();
    const isAdmin = isStaffAdminFromAppMetadata(auth.user);
    const { data: site } = await admin
      .from('analytics_sites')
      .select('id, user_id')
      .eq('id', siteId)
      .maybeSingle();
    if (!site) return err('NOT_FOUND', 'Site not found', { status: 404 });
    const ownerIds = await listAccessibleOwnerIds(session, auth.user.id);
    if (!isAdmin && !ownerIds.includes(String(site.user_id || ''))) {
      return err('FORBIDDEN', 'Not your analytics site', { status: 403 });
    }

    const { loadHolderLicense, moduleLicenseBlocks } = await import('@/lib/licensing/gate');
    const { evaluateLicense } = await import('@/lib/licensing/evaluate');
    const { analyticsRetentionHours } = await import('@/lib/modules/analytics/service');
    if (!isAdmin && (await moduleLicenseBlocks({ productId: 'analytics', holderType: 'user', holderId: String(site.user_id) }))) {
      return err('FORBIDDEN', 'VaultAnalytics license is not active', { status: 403 });
    }
    const loaded = await loadHolderLicense({
      productId: 'analytics',
      holderType: 'user',
      holderId: String(site.user_id),
    });
    const evaluation = loaded.tableReady ? evaluateLicense(loaded.license) : null;
    const funnelRaw = new URL(req.url).searchParams.get('funnel') || '';
    const funnelSteps = funnelRaw.split(',').map((s) => s.trim()).filter(Boolean);
    if (funnelSteps.length >= 2 && loaded.tableReady) {
      if (!evaluation?.allowed || evaluation.features.funnels !== true) {
        return err('FORBIDDEN', 'Funnels require an analytics Pro or Business license', { status: 403 });
      }
    }
    const retentionHours = isAdmin ? 24 * 365 : analyticsRetentionHours(evaluation?.tier, evaluation?.features);
    const summary = await querySiteSummary(admin, siteId, {
      sinceHours: Math.min(sinceHours, retentionHours),
      funnelSteps,
      retentionHours,
    });
    return ok(summary);
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'Query failed', { status: 500 });
  }
}
