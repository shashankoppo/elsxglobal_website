export const dynamic = 'force-dynamic';

import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import {

  canInviteToOrg,
  canManageOrg,
  createOrganization,
  getOrgMembership,
  inviteOrgMember,
  claimOrgEmailInvites,
  cancelOrgEmailInvite,
  listPendingOrgInvites,
  acceptOrgInvite,
  declineOrgInvite,
  listOrgMembers,
  listUserOrganizations,
  removeOrgMember,
  updateOrgMemberRole,
  renameOrganization,
  archiveOrganization,
  leaveOrganization,
} from '@/lib/orgs';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

/**
 * Agency IAM uses getUser() and the user-scoped client. Membership is read
 * from organization_members under RLS, so another org id cannot be loaded.
 * Staff privilege stays on app_metadata; org roles never grant admin.
 */
const SAFE_ORG_ERRORS = new Set([
  'Organization name required',
  'Valid email required',
  'Invalid role',
  'Invitee is already an active member',
  'Invite not found',
  'Invite accept failed',
  'Invite decline failed',
  'Member not found',
  'Cannot demote the last owner',
  'Cannot remove the last owner',
  'Failed to create organization',
  'Invite failed',
  'Unable to load members',
  'Role update failed',
  'Remove failed',
  'Failed to update organization',
  'monthlyLimitPaise must be positive',
  'Budget upsert failed',
]);

function publicOrgError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return SAFE_ORG_ERRORS.has(message) ? message : 'Organization action failed';
}

async function requireUser() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return { ok: false as const, response: err('UNAUTHORIZED', 'Unauthorized', { status: 401 }) };
  }
  return { ok: true as const, session, user: data.user, userId: data.user.id };
}

async function deskGet() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  await claimOrgEmailInvites(auth.session, auth.userId, String(auth.user.email || ''));
  const [memberships, pendingInvites] = await Promise.all([
    listUserOrganizations(auth.session, auth.userId),
    listPendingOrgInvites(auth.session, auth.userId),
  ]);
  return ok({ memberships, pendingInvites });
}

async function deskPost(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 });
  }

  const action = String(body.action || 'create');

  try {
    if (action === 'set_budget') {
      const orgId = String(body.org_id || '');
      const allowed = await canManageOrg(auth.session, orgId, auth.userId);
      if (!allowed) {
        return err('FORBIDDEN', 'Only org owners/operators can set budgets', { status: 403 });
      }
      const { upsertOrgBudget, evaluateOrgBudget } = await import('@/lib/billing/orgBudgets');
      const budget = await upsertOrgBudget(auth.session, {
        orgId,
        monthlyLimitPaise: Math.round(Number(body.monthly_limit_inr || 0) * 100),
        alertThresholdPercent:
          body.alert_threshold_percent != null ? Number(body.alert_threshold_percent) : 80,
        softBlock: Boolean(body.soft_block),
        createdBy: auth.userId,
      });
      const usage = await evaluateOrgBudget(auth.session, orgId);
      return ok({ budget, usage });
    }

    if (action === 'get_budget') {
      const orgId = String(body.org_id || '');
      const membership = await getOrgMembership(auth.session, orgId, auth.userId);
      if (!membership) {
        return err('NOT_FOUND', 'Organization not found', { status: 404 });
      }
      const { getOrgBudget, evaluateOrgBudget } = await import('@/lib/billing/orgBudgets');
      const budget = await getOrgBudget(auth.session, orgId);
      const usage = orgId ? await evaluateOrgBudget(auth.session, orgId) : null;
      return ok({ budget, usage });
    }

    if (action === 'invite') {
      const orgId = String(body.org_id || '');
      const allowed = await canInviteToOrg(auth.session, orgId, auth.userId);
      if (!allowed) {
        return err('FORBIDDEN', 'Only org owners/operators/billing can invite', { status: 403 });
      }
      const member = await inviteOrgMember(auth.session, {
        orgId,
        email: String(body.email || ''),
        role: String(body.role || 'viewer') as 'owner' | 'operator' | 'billing' | 'viewer',
        invitedBy: auth.userId,
      });
      const inviteEmail = String(body.email || '')
        .trim()
        .toLowerCase();
      if (inviteEmail) {
        const { emitMailEvent } = await import('@/lib/mail');
        void emitMailEvent('org_invite', {
          to: inviteEmail,
          subject: 'You were invited to an ELSxGlobal organization',
          message:
            'A teammate invited you to an agency organization. Sign in to Portal → Agency / Org and accept the invite before shared seats open.',
          href: '/portal/organization',
        });
        const { notifyUser } = await import('@/lib/notifications');
        if (member?.user_id) {
          void notifyUser({
            userId: String(member.user_id),
            type: 'system',
            title: 'Organization invite',
            message: 'Accept the invite in Agency / Org to join the organization.',
            href: '/portal/organization',
            severity: 'info',
          });
        }
      }
      return ok({ member });
    }

    if (action === 'list_members') {
      const orgId = String(body.org_id || '');
      const membership = await getOrgMembership(auth.session, orgId, auth.userId);
      if (!membership) {
        return err('NOT_FOUND', 'Organization not found', { status: 404 });
      }
      const members = await listOrgMembers(auth.session, orgId);
      return ok({ members });
    }

    if (action === 'update_member_role') {
      const orgId = String(body.org_id || '');
      const actor = await getOrgMembership(auth.session, orgId, auth.userId);
      if (!actor || actor.role !== 'owner') {
        return err('FORBIDDEN', 'Only org owners can change roles', { status: 403 });
      }
      const member = await updateOrgMemberRole(auth.session, {
        orgId,
        memberId: String(body.member_id || ''),
        role: String(body.role || 'viewer') as 'owner' | 'operator' | 'billing' | 'viewer',
        actorUserId: auth.userId,
      });
      return ok({ member });
    }

    if (action === 'rename') {
      const orgId = String(body.org_id || '');
      const actor = await getOrgMembership(auth.session, orgId, auth.userId);
      if (!actor || actor.role !== 'owner') {
        return err('FORBIDDEN', 'Only org owners can rename the organization', { status: 403 });
      }
      const organization = await renameOrganization(auth.session, {
        orgId,
        name: String(body.name || ''),
        billingEmail: body.billing_email != null ? String(body.billing_email) : undefined,
        gstNumber: body.gst_number != null ? String(body.gst_number) : undefined,
      });
      return ok({ organization });
    }

    if (action === 'archive') {
      const orgId = String(body.org_id || '');
      const actor = await getOrgMembership(auth.session, orgId, auth.userId);
      if (!actor || actor.role !== 'owner') {
        return err('FORBIDDEN', 'Only org owners can archive the organization', { status: 403 });
      }
      const organization = await archiveOrganization(auth.session, orgId);
      return ok({ organization });
    }

    if (action === 'accept_invite') {
      const orgId = String(body.org_id || '');
      const member = await acceptOrgInvite(auth.session, { orgId, userId: auth.userId });
      return ok({ member });
    }

    if (action === 'decline_invite') {
      const orgId = String(body.org_id || '');
      const result = await declineOrgInvite(auth.session, { orgId, userId: auth.userId });
      return ok(result);
    }

    if (action === 'leave') {
      const orgId = String(body.org_id || '');
      const result = await leaveOrganization(auth.session, { orgId, userId: auth.userId });
      return ok(result);
    }

    if (action === 'remove_member') {
      const orgId = String(body.org_id || '');
      const actor = await getOrgMembership(auth.session, orgId, auth.userId);
      if (!actor || actor.role !== 'owner') {
        return err('FORBIDDEN', 'Only org owners can remove members', { status: 403 });
      }
      const memberId = String(body.member_id || '');
      if (memberId.startsWith('email:')) {
        const result = await cancelOrgEmailInvite(auth.session, orgId, memberId);
        return ok(result);
      }
      const result = await removeOrgMember(auth.session, {
        orgId,
        memberId,
      });
      return ok(result);
    }

    const org = await createOrganization(auth.session, {
      name: String(body.name || ''),
      billingEmail: (body.billing_email as string) || auth.user.email || null,
      gstNumber: (body.gst_number as string) || null,
      createdBy: auth.userId,
    });
    return ok({ organization: org });
  } catch (e) {
    return err('ORG_ERROR', publicOrgError(e), { status: 400 });
  }
}

const handlers = withDeskEvents('desk.members', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
