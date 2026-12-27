import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import {
  addVdrDocument,
  createVdrRoom,
  listVdrDocuments,
  listVdrRooms,
  mintVdrShareLink,
  setVdrRoomStatus,
} from '@/lib/modules/vdr';
import { callerModuleLicenseBlocks } from '@/lib/licensing/gate';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { listAccessibleOwnerIds, listCompanySeatGrants } from '@/lib/portal/serviceAccess';
import { resolveCloudCreateOwnerId } from '@/lib/portal/cloudDeskAccess';

export const dynamic = 'force-dynamic';

async function requireUser() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { error: err('UNAUTHORIZED', 'Sign in required', { status: 401 }) };
  return { supabase, user: data.user };
}

async function vdrOwners(supabase: ReturnType<typeof createUserScopedClient>, callerId: string) {
  const readIds = await listAccessibleOwnerIds(supabase, callerId);
  const grants = await listCompanySeatGrants(supabase, callerId);
  const operateIds = Array.from(
    new Set([callerId, ...grants.filter((row) => row.role === 'operator').map((row) => row.ownerId)])
  );
  return { readIds, operateIds };
}

export async function GET(req: NextRequest) {
  const ctx = await requireUser();
  if ('error' in ctx && ctx.error) return ctx.error;
  if (
    !isStaffAdminFromAppMetadata(ctx.user) &&
    (await callerModuleLicenseBlocks(ctx.user, 'vdr'))
  ) {
    return err('FORBIDDEN', 'VaultVDR license is not active', { status: 403 });
  }
  const { readIds } = await vdrOwners(ctx.supabase, ctx.user.id);
  const roomId = new URL(req.url).searchParams.get('room_id') || '';
  const documentId = new URL(req.url).searchParams.get('document_id') || '';
  if (roomId && documentId) {
    try {
      const documents = await listVdrDocuments(ctx.supabase, {
        roomId,
        ownerUserId: ctx.user.id,
        ownerUserIds: readIds,
      });
      const document = documents.find((row) => row.id === documentId);
      if (!document?.storage_key) return err('NOT_FOUND', 'Document bytes are not stored for this file', { status: 404 });
      const { data: room } = await ctx.supabase
        .from('vdr_rooms')
        .select('owner_user_id')
        .eq('id', roomId)
        .maybeSingle();
      const { getStoredObject } = await import('@/lib/storage/objectStore');
      const stored = await getStoredObject({
        supabase: ctx.supabase,
        tenantId: String(room?.owner_user_id || ctx.user.id),
        bucketName: 'vdr',
        objectKey: document.storage_key,
      });
      if (!stored.ok) return err('UNAVAILABLE', stored.message, { status: 503 });
      return new Response(new Uint8Array(stored.body), {
        headers: {
          'Content-Type': stored.contentType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${String(document.title || 'document').replace(/"/g, '')}"`,
        },
      });
    } catch (e) {
      if (e instanceof DomainError) {
        const p = problemFromDomainError(e);
        return err(p.code.toUpperCase(), p.detail, { status: e.status });
      }
      return err('INTERNAL', 'VDR request failed', { status: 500 });
    }
  }
  if (roomId) {
    try {
      const documents = await listVdrDocuments(ctx.supabase, {
        roomId,
        ownerUserId: ctx.user.id,
        ownerUserIds: readIds,
      });
      return ok({ documents });
    } catch (e) {
      if (e instanceof DomainError) {
        const p = problemFromDomainError(e);
        return err(p.code.toUpperCase(), p.detail, { status: e.status });
      }
      return err('INTERNAL', 'VDR request failed', { status: 500 });
    }
  }
  const rooms = await listVdrRooms(ctx.supabase, ctx.user.id, readIds);
  return ok({ rooms, product: 'vdr', first_party: true });
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireUser();
    if ('error' in ctx && ctx.error) return ctx.error;
    if (
      !isStaffAdminFromAppMetadata(ctx.user) &&
      (await callerModuleLicenseBlocks(ctx.user, 'vdr'))
    ) {
      return err('FORBIDDEN', 'VaultVDR license is not active', { status: 403 });
    }
    const { operateIds } = await vdrOwners(ctx.supabase, ctx.user.id);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'create_room');
    if (action === 'create_room') {
      const created = await resolveCloudCreateOwnerId(
        ctx.supabase,
        ctx.user.id,
        body.owner_id != null ? String(body.owner_id) : null
      );
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      const room = await createVdrRoom(ctx.supabase, {
        ownerUserId: created.ownerId,
        title: String(body.title || ''),
        ndaRequired: body.nda_required !== false,
        watermark: body.watermark !== false,
      });
      return ok({ room });
    }
    if (action === 'add_document') {
      const document = await addVdrDocument(ctx.supabase, {
        roomId: String(body.room_id || ''),
        ownerUserId: ctx.user.id,
        ownerUserIds: operateIds,
        title: String(body.title || ''),
        storageKey: body.storage_key ? String(body.storage_key) : undefined,
      });
      return ok({ document });
    }
    if (action === 'upload_document') {
      const roomId = String(body.room_id || '');
      const title = String(body.title || '').trim();
      const raw = String(body.content_base64 || '');
      if (!title || !raw) return err('VALIDATION', 'Document title and file bytes are required', { status: 400 });
      const bytes = Buffer.from(raw, 'base64');
      if (!bytes.length || bytes.length > 8 * 1024 * 1024) {
        return err('VALIDATION', 'File must be between 1 byte and 8 MB', { status: 400 });
      }
      const { data: room } = await ctx.supabase
        .from('vdr_rooms')
        .select('owner_user_id')
        .eq('id', roomId)
        .maybeSingle();
      if (!room || !operateIds.includes(String(room.owner_user_id || ''))) {
        return err('NOT_FOUND', 'VDR room not found', { status: 404 });
      }
      const objectKey = `${roomId}/${Date.now()}-${title.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80)}`;
      const { putStoredObject } = await import('@/lib/storage/objectStore');
      const stored = await putStoredObject({
        supabase: ctx.supabase,
        tenantId: String(room.owner_user_id),
        bucketName: 'vdr',
        objectKey,
        body: bytes,
        contentType: String(body.content_type || 'application/octet-stream'),
      });
      if (!stored.ok) return err('UNAVAILABLE', stored.message, { status: 503 });
      const document = await addVdrDocument(ctx.supabase, {
        roomId,
        ownerUserId: ctx.user.id,
        ownerUserIds: operateIds,
        title,
        storageKey: objectKey,
      });
      return ok({ document });
    }
    if (action === 'set_status' || action === 'close_room' || action === 'reopen_room') {
      const status = action === 'close_room' ? 'closed' : action === 'reopen_room' ? 'active' : String(body.status || '');
      const room = await setVdrRoomStatus(ctx.supabase, {
        roomId: String(body.room_id || ''),
        ownerUserId: ctx.user.id,
        ownerUserIds: operateIds,
        status,
      });
      return ok({ room });
    }
    if (action === 'share') {
      const link = await mintVdrShareLink(ctx.supabase, {
        roomId: String(body.room_id || ''),
        ownerUserId: ctx.user.id,
        ownerUserIds: operateIds,
        expiresHours: Number(body.expires_hours || 72),
      });
      return ok({ share: link });
    }
    return err('VALIDATION', 'Unknown VDR action', { status: 400 });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'VDR request failed', { status: 500 });
  }
}
