import { NextRequest } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import {
  createAnalyticsSite,
  deleteAnalyticsSite,
  listAnalyticsSites,
  updateAnalyticsSite,
} from '@/lib/modules/analytics';
import { callerModuleLicenseBlocks, loadLicenseSeatCap } from '@/lib/licensing/gate';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { listAccessibleOwnerIds, listCompanySeatGrants } from '@/lib/portal/serviceAccess';
import { resolveCloudCreateOwnerId } from '@/lib/portal/cloudDeskAccess';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

async function deskGet() {
  try {
    const session = createUserScopedClient();
    const { data: auth, error } = await session.auth.getUser();
    if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(session, auth.user, 'analytics');
    if (unpaid) return unpaid;
    const isAdmin = isStaffAdminFromAppMetadata(auth.user);
    if (!isAdmin && (await callerModuleLicenseBlocks(auth.user, 'analytics'))) {
      return err('FORBIDDEN', 'VaultAnalytics license is not active', { status: 403 });
    }
    const admin = createServiceClient();
    const ownerIds = isAdmin ? undefined : await listAccessibleOwnerIds(session, auth.user.id);
    const sites = await listAnalyticsSites(admin, {
      userId: auth.user.id,
      userIds: ownerIds,
      staff: isAdmin,
    });
    return ok({ sites });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'List failed', { status: 500 });
  }
}

async function deskPost(req: NextRequest) {
  try {
    const session = createUserScopedClient();
    const { data: auth, error } = await session.auth.getUser();
    if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
    const isAdmin = isStaffAdminFromAppMetadata(auth.user);
    const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockUnpaidCloudCreate(auth.user, { category: 'analytics' });
    if (blocked) return blocked;
    const body = await req.json().catch(() => ({}));
    const requestedOwner = body.user_id != null ? String(body.user_id) : '';
    let ownerId = auth.user.id;
    if (isAdmin && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedOwner)) {
      ownerId = requestedOwner;
    } else {
      const created = await resolveCloudCreateOwnerId(session, auth.user.id, requestedOwner || null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      ownerId = created.ownerId;
    }
    if (!isAdmin && (await callerModuleLicenseBlocks(auth.user, 'analytics'))) {
      return err('FORBIDDEN', 'VaultAnalytics license is not active', { status: 403 });
    }
    const seats = await loadLicenseSeatCap({
      productId: 'analytics',
      holderType: 'user',
      holderId: ownerId,
    });
    const admin = createServiceClient();
    if (!isAdmin && seats.tableReady && seats.seats > 0) {
      const existing = await listAnalyticsSites(admin, { userId: ownerId });
      if (existing.length >= seats.seats) {
        return err('FORBIDDEN', 'Analytics site seat cap reached for this license', { status: 403 });
      }
    }
    const created = await createAnalyticsSite(admin, {
      userId: ownerId,
      name: String(body.name || ''),
      domain: body.domain ? String(body.domain) : undefined,
      orgId: body.org_id,
      resellerId: isAdmin ? undefined : auth.user.app_metadata?.reseller_id,
    });
    return ok({
      site: created.site,
      write_key: created.writeKey,
      note: 'Store write_key now — it is shown once. Use X-VaultAnalytics-Key on /api/v1/analytics/ingest.',
    });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'Create failed', { status: 500 });
  }
}

async function deskPatch(req: NextRequest) {
  try {
    const session = createUserScopedClient();
    const { data: auth, error } = await session.auth.getUser();
    if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
    const body = await req.json().catch(() => ({}));
    const siteId = String(body.id || body.site_id || '');
    if (!/^[0-9a-f-]{36}$/i.test(siteId)) {
      return err('VALIDATION', 'site_id UUID required', { status: 400 });
    }
    const isAdmin = isStaffAdminFromAppMetadata(auth.user);
    const grants = await listCompanySeatGrants(session, auth.user.id);
    const operateIds = [auth.user.id, ...grants.filter((row) => row.role === 'operator').map((row) => row.ownerId)];
    const site = await updateAnalyticsSite(session, {
      siteId,
      userId: auth.user.id,
      userIds: operateIds,
      staff: isAdmin,
      name: body.name != null ? String(body.name) : undefined,
      domain: body.domain !== undefined ? (body.domain == null ? null : String(body.domain)) : undefined,
      isActive: body.is_active != null ? Boolean(body.is_active) : undefined,
    });
    return ok({ site });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'Update failed', { status: 500 });
  }
}

async function deskDelete(req: NextRequest) {
  try {
    const session = createUserScopedClient();
    const { data: auth, error } = await session.auth.getUser();
    if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const siteId = String(body.id || body.site_id || url.searchParams.get('id') || url.searchParams.get('site_id') || '');
    if (!/^[0-9a-f-]{36}$/i.test(siteId)) {
      return err('VALIDATION', 'site_id UUID required', { status: 400 });
    }
    const isAdmin = isStaffAdminFromAppMetadata(auth.user);
    const grants = await listCompanySeatGrants(session, auth.user.id);
    const operateIds = [auth.user.id, ...grants.filter((row) => row.role === 'operator').map((row) => row.ownerId)];
    await deleteAnalyticsSite(session, { siteId, userId: auth.user.id, userIds: operateIds, staff: isAdmin });
    return ok({ deleted: true, id: siteId });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'Delete failed', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.analytics', { GET: deskGet, POST: deskPost, PATCH: deskPatch, DELETE: deskDelete });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
