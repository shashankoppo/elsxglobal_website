export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { getPendingApprovals, getApprovalHistory, approveStaffRequest, rejectStaffRequest } from '@/lib/action-gateway/gateway';
import { ActionActor } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { requireAuth, hasValidAdminSecret } from '@/lib/supabase/auth-helpers';

export async function GET(req: NextRequest) {
  try {
    const isSecretAdmin = hasValidAdminSecret(req);
    let effectiveTenantId: string | undefined;
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope') || 'pending';

    if (isSecretAdmin) {
      effectiveTenantId = searchParams.get('tenantId') || undefined;
    } else {
      const auth = await requireAuth();
      if (!auth.ok) return auth.response;
      // Only admins may inspect arbitrary or global approval queues; non-admins are locked to their own tenant
      effectiveTenantId = auth.user.isAdmin
        ? searchParams.get('tenantId') || undefined
        : auth.tenantId;
    }

    const approvals =
      scope === 'history' ? await getApprovalHistory(effectiveTenantId) : await getPendingApprovals(effectiveTenantId);
    return NextResponse.json({ approvals, scope: scope === 'history' ? 'history' : 'pending' });
  } catch (err: unknown) {
    return NextResponse.json({ error: 'Approval queue could not be loaded' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const isSecretAdmin = hasValidAdminSecret(req);
    let verifiedStaffActor: ActionActor | null = null;

    if (!isSecretAdmin) {
      const auth = await requireAuth();
      if (!auth.ok) return auth.response;
      if (!auth.user.isAdmin) {
        return NextResponse.json(
          { error: 'Forbidden: Staff admin privileges required' },
          { status: 403 }
        );
      }
      verifiedStaffActor = {
        id: auth.userId,
        type: 'user',
        tenantId: 'global',
        email: auth.user.email,
        roles: [auth.user.role || 'super_admin'],
      };
    }

    const body = await req.json();
    const { action, requestId, staffActor, staff2FaToken, rejectionReason } = body;

    if (!requestId || !action) {
      return NextResponse.json(
        { error: 'Missing required parameters: requestId and action' },
        { status: 400 }
      );
    }

    const effectiveStaffActor: ActionActor = verifiedStaffActor || staffActor || {
      id: 'staff_master_admin',
      type: 'user',
      tenantId: 'global',
      email: CONTACT.email.general,
      roles: ['super_admin'],
    };

    if (action === 'approve') {
      if (!staff2FaToken) {
        return NextResponse.json(
          { error: 'Staff 2FA token is required for Tier 3 dual authorization' },
          { status: 400 }
        );
      }

      const result = await approveStaffRequest(requestId, effectiveStaffActor, staff2FaToken);
      return NextResponse.json({ success: true, result });
    }

    if (action === 'reject') {
      const reason = rejectionReason || 'Action rejected by security staff review.';
      const updatedRequest = await rejectStaffRequest(requestId, effectiveStaffActor, reason);
      return NextResponse.json({ success: true, request: updatedRequest });
    }

    return NextResponse.json({ error: `Invalid action '${action}'` }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error modifying approval request';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
