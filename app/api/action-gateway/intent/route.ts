export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionActor, ActionIntent } from '@/lib/action-gateway/types';
import { hasValidAdminSecret, requireAuth } from '@/lib/supabase/auth-helpers';
import '@/lib/ai/agents/agent-run-handler';

/**
 * Map verified session privileges → Action Gateway roles.
 * Never trust client-supplied roles (validator treats super_admin as tenant bypass).
 */
function rolesFromVerifiedAuth(user: {
  role: string | undefined;
  isAdmin: boolean;
}): string[] {
  if (!user.isAdmin) return ['developer'];
  if (user.role === 'admin' || user.role === 'master_admin') return ['admin'];
  return ['super_admin', 'admin'];
}

/**
 * Bind actor from verified session / admin secret.
 * Client-supplied intent.actor is discarded entirely (AGENTS.md 2.1 / 2.2).
 */
async function resolveBoundActor(req: NextRequest): Promise<
  | { ok: true; actor: ActionActor; user?: { id: string; email?: string | null; app_metadata?: Record<string, unknown> | null } }
  | { ok: false; response: NextResponse }
> {
  const { clientIpFromHeaders } = await import('@/lib/http/rateLimit');
  const clientIp = clientIpFromHeaders(req.headers) === 'unknown' ? '127.0.0.1' : clientIpFromHeaders(req.headers);

  if (hasValidAdminSecret(req)) {
    const tenantId = req.headers.get('x-vaulthost-tenant');
    if (!tenantId) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'x-vaulthost-tenant required with x-admin-secret' },
          { status: 400 }
        ),
      };
    }
    return {
      ok: true,
      actor: {
        id: req.headers.get('x-vaulthost-actor') || 'admin-service-account',
        type: 'system',
        tenantId,
        // Tenant-scoped admin — resource URI must still match tenantId
        roles: ['admin'],
        clientIp,
      },
    };
  }

  const auth = await requireAuth();
  if (!auth.ok) return { ok: false, response: auth.response };

  const { assertSignedTenantHeaderBound } = await import('@/lib/tenancy/signedContext');
  const boundHeader = assertSignedTenantHeaderBound(req.headers, auth.userId);
  if (!boundHeader.ok) {
    return {
      ok: false,
      response: NextResponse.json({ error: boundHeader.reason }, { status: 403 }),
    };
  }

  return {
    ok: true,
    actor: {
      id: auth.userId,
      type: 'user',
      tenantId: auth.tenantId,
      email: auth.user.email,
      roles: rolesFromVerifiedAuth(auth.user),
      clientIp,
    },
    user: auth.user,
  };
}

export async function POST(req: NextRequest) {
  try {
    const bound = await resolveBoundActor(req);
    if (!bound.ok) return bound.response;

    const body = await req.json();
    const rawIntent = (body.intent || (body.intentId ? body : null)) as ActionIntent | null;
    const options = body.options || {
      confirmationToken: body.confirmationToken,
      stepUpAuthToken: body.stepUpAuthToken,
      approverStaffId: body.approverStaffId,
      staffPasscode: body.staffPasscode,
    };

    if (!rawIntent || !rawIntent.intentId) {
      return NextResponse.json(
        { error: 'Missing required field: intent or valid intentId' },
        { status: 400 }
      );
    }

    // Overwrite actor — never forward client id / tenantId / roles
    const { bindIntentToVerifiedUser } = await import('@/lib/action-gateway/bindActor');
    const intent: ActionIntent =
      bound.actor.type === 'user' && bound.user
        ? bindIntentToVerifiedUser(rawIntent, bound.user)
        : { ...rawIntent, actor: bound.actor };

    const { actionNeedsPurchase, blockUnpaidCloudCreate, categoryFromGatewayIntent } = await import('@/lib/billing/entitlement');
    if (actionNeedsPurchase(intent.actionVerb) && bound.actor.type === 'user') {
      const blocked = await blockUnpaidCloudCreate({
        id: bound.actor.id,
        email: bound.actor.email,
      }, { category: categoryFromGatewayIntent(intent) });
      if (blocked) return blocked;
    }

    const result = await processActionIntent(intent, options);
    const output = (result.executionOutput || {}) as { executeInRoute?: boolean; persisted?: boolean };
    if (
      result.status === 'executed' &&
      output.executeInRoute &&
      output.persisted !== true &&
      !/^(get|list|describe|read|query|get_records|get_status)$/i.test(String(intent.actionVerb || ''))
    ) {
      return NextResponse.json(
        {
          ...result,
          status: 'rejected',
          message: 'This mutation persists on the product HTTP desk. Call that desk route so the row is written.',
        },
        { status: 409 },
      );
    }

    let httpStatus = 200;
    if (result.status === 'require_confirmation') httpStatus = 202;
    if (result.status === 'require_step_up_auth') httpStatus = 401;
    if (result.status === 'enqueued_for_approval') httpStatus = 202;
    if (result.status === 'rejected') httpStatus = 400;

    return NextResponse.json(result, { status: httpStatus });
  } catch {
    return NextResponse.json({ error: 'Action Gateway execution failed' }, { status: 500 });
  }
}
