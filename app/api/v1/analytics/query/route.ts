import { NextRequest } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import { querySiteSummary } from '@/lib/modules/analytics';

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
    const isAdmin = auth.user.app_metadata?.role === 'admin';
    const { data: site } = await admin
      .from('analytics_sites')
      .select('id, user_id')
      .eq('id', siteId)
      .maybeSingle();
    if (!site) return err('NOT_FOUND', 'Site not found', { status: 404 });
    if (!isAdmin && site.user_id !== auth.user.id) {
      return err('FORBIDDEN', 'Not your analytics site', { status: 403 });
    }

    const funnelRaw = new URL(req.url).searchParams.get('funnel') || '';
    const funnelSteps = funnelRaw.split(',').map((s) => s.trim()).filter(Boolean);
    if (funnelSteps.length >= 2) {
      const { loadHolderLicense } = await import('@/lib/licensing/gate');
      const { evaluateLicense } = await import('@/lib/licensing/evaluate');
      const loaded = await loadHolderLicense({
        productId: 'analytics',
        holderType: 'user',
        holderId: String(site.user_id),
      });
      if (loaded.tableReady) {
        const evaluation = evaluateLicense(loaded.license);
        if (!evaluation.allowed || evaluation.features.funnels !== true) {
          return err('FORBIDDEN', 'Funnels require an analytics Pro or Business license', { status: 403 });
        }
      }
    }
    const summary = await querySiteSummary(admin, siteId, { sinceHours, funnelSteps });
    return ok(summary);
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'Query failed', { status: 500 });
  }
}
