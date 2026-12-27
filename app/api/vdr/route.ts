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
import { moduleLicenseBlocks } from '@/lib/licensing/gate';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';

export const dynamic = 'force-dynamic';

async function requireUser() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { error: err('UNAUTHORIZED', 'Sign in required', { status: 401 }) };
  return { supabase, user: data.user };
}

export async function GET(req: NextRequest) {
  const ctx = await requireUser();
  if ('error' in ctx && ctx.error) return ctx.error;
  if (
    !isStaffAdminFromAppMetadata(ctx.user) &&
    (await moduleLicenseBlocks({ productId: 'vdr', holderType: 'user', holderId: ctx.user.id }))
  ) {
    return err('FORBIDDEN', 'VaultVDR license is not active', { status: 403 });
  }
  const roomId = new URL(req.url).searchParams.get('room_id') || '';
  const documentId = new URL(req.url).searchParams.get('document_id') || '';
  if (roomId && documentId) {
    try {
      const documents = await listVdrDocuments(ctx.supabase, {
        roomId,
        ownerUserId: ctx.user.id,
      });
      const document = documents.find((row) => row.id === documentId);
      if (!document?.storage_key) return err('NOT_FOUND', 'Document bytes are not stored for this file', { status: 404 });
      const { getStoredObject } = await import('@/lib/storage/objectStore');
      const stored = await getStoredObject({
        supabase: ctx.supabase,
        tenantId: ctx.user.id,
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
  const rooms = await listVdrRooms(ctx.supabase, ctx.user.id);
  return ok({ rooms, product: 'vdr', first_party: true });
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireUser();
    if ('error' in ctx && ctx.error) return ctx.error;
    if (
      !isStaffAdminFromAppMetadata(ctx.user) &&
      (await moduleLicenseBlocks({ productId: 'vdr', holderType: 'user', holderId: ctx.user.id }))
    ) {
      return err('FORBIDDEN', 'VaultVDR license is not active', { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'create_room');
    if (action === 'create_room') {
      const room = await createVdrRoom(ctx.supabase, {
        ownerUserId: ctx.user.id,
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
      const objectKey = `${roomId}/${Date.now()}-${title.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80)}`;
      const { putStoredObject } = await import('@/lib/storage/objectStore');
      const stored = await putStoredObject({
        supabase: ctx.supabase,
        tenantId: ctx.user.id,
        bucketName: 'vdr',
        objectKey,
        body: bytes,
        contentType: String(body.content_type || 'application/octet-stream'),
      });
      if (!stored.ok) return err('UNAVAILABLE', stored.message, { status: 503 });
      const document = await addVdrDocument(ctx.supabase, {
        roomId,
        ownerUserId: ctx.user.id,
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
        status,
      });
      return ok({ room });
    }
    if (action === 'share') {
      const link = await mintVdrShareLink(ctx.supabase, {
        roomId: String(body.room_id || ''),
        ownerUserId: ctx.user.id,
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
