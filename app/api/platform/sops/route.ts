import { NextRequest } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import { getSop, listSops, upsertAdminSop } from '@/lib/modules/sops';
import { syncRegistryToDb } from '@/lib/modules/sops/sync';
import type { SopAudience, SopStatus } from '@/lib/modules/sops';

export const dynamic = 'force-dynamic';

function mapErr(e: unknown) {
  if (e instanceof DomainError) {
    const p = problemFromDomainError(e);
    return err(p.code.toUpperCase(), p.detail, { status: e.status, details: p });
  }
  return err('INTERNAL', 'Unexpected error', { status: 500 });
}

async function sessionUser() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

export async function GET(req: NextRequest) {
  try {
    const user = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });

    const url = new URL(req.url);
    const slug = url.searchParams.get('slug');
    const admin = createServiceClient();
    const { isStaffAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
    const staff = isStaffAdminFromAppMetadata(user);

    if (slug) {
      const sop = await getSop(admin, slug);
      if (!sop) return err('NOT_FOUND', 'SOP not found', { status: 404 });
      if (sop.status !== 'published' && !staff) return err('FORBIDDEN', 'SOP not published', { status: 403 });
      if (sop.audience === 'staff' && !staff) return err('FORBIDDEN', 'Staff SOP', { status: 403 });
      return ok({ sop });
    }

    const audienceParam = url.searchParams.get('audience');
    const audience = (audienceParam || (staff ? 'all' : 'all')) as SopAudience | 'all';
    const category = url.searchParams.get('category') || undefined;
    const status = (url.searchParams.get('status') || (staff ? 'all' : 'published')) as SopStatus | 'all';
    const includeSteps = url.searchParams.get('steps') !== '0';

    let sops = await listSops(admin, {
      audience: staff ? audience : 'all',
      category,
      status: staff ? status : 'published',
      includeSteps,
    });

    if (!staff) {
      // Customers/resellers/partners see published non-staff SOPs only
      sops = sops.filter((s) => s.status === 'published' && s.audience !== 'staff');
      if (audienceParam && audienceParam !== 'all') {
        sops = sops.filter((s) => s.audience === audienceParam);
      }
    }

    return ok({ sops, count: sops.length });
  } catch (e) {
    return mapErr(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
    const { isStaffAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
    if (!isStaffAdminFromAppMetadata(user)) return err('FORBIDDEN', 'Staff only', { status: 403 });

    const body = await req.json().catch(() => ({}));
    const admin = createServiceClient();

    if (body?.action === 'sync_registry') {
      const result = await syncRegistryToDb(admin);
      return ok({ synced: true, ...result });
    }

    if (body?.action === 'upsert') {
      const sop = await upsertAdminSop(admin, {
        slug: String(body.slug || ''),
        title: String(body.title || ''),
        category: String(body.category || 'ops'),
        audience: String(body.audience || 'staff'),
        riskTier: Number(body.riskTier ?? body.risk_tier ?? 0),
        status: String(body.status || 'draft'),
        summary: String(body.summary || ''),
        kbSlug: body.kbSlug ?? body.kb_slug ?? null,
        steps: Array.isArray(body.steps)
          ? body.steps.map((st: Record<string, unknown>, i: number) => ({
              order: Number(st.order ?? st.step_order ?? i + 1),
              title: String(st.title || ''),
              body: String(st.body || ''),
              actionHint: st.actionHint ? String(st.actionHint) : st.action_hint ? String(st.action_hint) : undefined,
              isHumanGate: Boolean(st.isHumanGate ?? st.is_human_gate),
            }))
          : [],
        actorId: user.id,
      });
      return ok({ sop });
    }

    return err('BAD_REQUEST', 'Unknown action. Use sync_registry | upsert', { status: 400 });
  } catch (e) {
    return mapErr(e);
  }
}
