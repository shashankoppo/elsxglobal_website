/**
 * First-party VaultVDR — rooms, documents, watermarked share links.
 * ConeShare remains an optional adapter; this module is the licensable backend.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';

export type VdrRoom = {
  id: string;
  owner_user_id: string;
  title: string;
  nda_required: boolean;
  watermark: boolean;
  status: string;
  created_at: string;
};

export type VdrDocument = {
  id: string;
  room_id: string;
  title: string;
  storage_key: string | null;
  created_at: string;
};

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function hashesEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function createVdrRoom(
  admin: SupabaseClient,
  opts: { ownerUserId: string; title: string; ndaRequired?: boolean; watermark?: boolean }
): Promise<VdrRoom> {
  const title = opts.title.trim();
  if (!title) throw new DomainError('validation', 'Room title is required');
  const { data, error } = await admin
    .from('vdr_rooms')
    .insert({
      owner_user_id: opts.ownerUserId,
      title,
      nda_required: opts.ndaRequired !== false,
      watermark: opts.watermark !== false,
      status: 'active',
    })
    .select('id, owner_user_id, title, nda_required, watermark, status, created_at')
    .single();
  if (error || !data) throw new DomainError('validation', 'Could not create VDR room', 503);
  return data as VdrRoom;
}

function vdrOwnerAllowed(
  ownerId: string,
  opts: { ownerUserId?: string; ownerUserIds?: string[]; staff?: boolean }
): boolean {
  if (opts.staff) return true;
  if (opts.ownerUserIds?.includes(ownerId)) return true;
  return Boolean(opts.ownerUserId && ownerId === opts.ownerUserId);
}

export async function setVdrRoomStatus(
  admin: SupabaseClient,
  opts: { roomId: string; ownerUserId?: string; ownerUserIds?: string[]; staff?: boolean; status: string }
): Promise<VdrRoom> {
  const status = String(opts.status || '').toLowerCase();
  if (status !== 'active' && status !== 'closed') {
    throw new DomainError('validation', 'Room status must be active or closed');
  }
  const { data: existing } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id, title, nda_required, watermark, status, created_at')
    .eq('id', opts.roomId)
    .maybeSingle();
  if (!existing) throw new DomainError('not_found', 'VDR room not found', 404);
  if (!vdrOwnerAllowed(String(existing.owner_user_id || ''), opts)) {
    throw new DomainError('forbidden', 'Not your VaultVDR room', 403);
  }
  const { data, error } = await admin
    .from('vdr_rooms')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', opts.roomId)
    .select('id, owner_user_id, title, nda_required, watermark, status, created_at')
    .single();
  if (error || !data) throw new DomainError('validation', 'Could not update VDR room', 503);
  return data as VdrRoom;
}

export async function listVdrRooms(
  admin: SupabaseClient,
  ownerUserId: string,
  ownerUserIds?: string[]
): Promise<VdrRoom[]> {
  let q = admin
    .from('vdr_rooms')
    .select('id, owner_user_id, title, nda_required, watermark, status, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  q = ownerUserIds?.length ? q.in('owner_user_id', ownerUserIds) : q.eq('owner_user_id', ownerUserId);
  const { data } = await q;
  return (data || []) as VdrRoom[];
}

export async function addVdrDocument(
  admin: SupabaseClient,
  opts: { roomId: string; ownerUserId: string; ownerUserIds?: string[]; title: string; storageKey?: string }
): Promise<VdrDocument> {
  const title = opts.title.trim();
  if (!title) throw new DomainError('validation', 'Document title is required');
  const { data: room } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id')
    .eq('id', opts.roomId)
    .maybeSingle();
  if (!room || !vdrOwnerAllowed(String(room.owner_user_id || ''), opts)) {
    throw new DomainError('not_found', 'VDR room not found', 404);
  }
  const { data, error } = await admin
    .from('vdr_documents')
    .insert({
      room_id: opts.roomId,
      title,
      storage_key: opts.storageKey || null,
    })
    .select('id, room_id, title, storage_key, created_at')
    .single();
  if (error || !data) throw new DomainError('validation', 'Could not add document', 503);
  return data as VdrDocument;
}

export async function mintVdrShareLink(
  admin: SupabaseClient,
  opts: { roomId: string; ownerUserId: string; ownerUserIds?: string[]; expiresHours?: number }
): Promise<{ token: string; expiresAt: string }> {
  const { data: room } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id, watermark, status')
    .eq('id', opts.roomId)
    .maybeSingle();
  if (!room || !vdrOwnerAllowed(String(room.owner_user_id || ''), opts)) {
    throw new DomainError('not_found', 'VDR room not found', 404);
  }
  if (room.status && room.status !== 'active') {
    throw new DomainError('forbidden', 'Share links can only be minted for an active room', 403);
  }
  const raw = `vdr_${crypto.randomBytes(24).toString('hex')}`;
  const hours = Math.min(Math.max(opts.expiresHours || 72, 1), 720);
  const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();
  const { error } = await admin.from('vdr_share_links').insert({
    room_id: opts.roomId,
    token_hash: hashToken(raw),
    token_prefix: raw.slice(0, 10),
    watermark: room.watermark !== false,
    expires_at: expiresAt,
  });
  if (error) throw new DomainError('validation', 'Could not mint share link', 503);
  const { appendModuleAuditEvent } = await import('@/lib/audit/hashChain');
  await appendModuleAuditEvent({
    productId: 'vdr',
    roomId: opts.roomId,
    eventType: 'share.minted',
    payload: { owner_user_id: opts.ownerUserId, expires_at: expiresAt },
  });
  return { token: raw, expiresAt };
}

export async function listVdrDocuments(
  admin: SupabaseClient,
  opts: { roomId: string; ownerUserId: string; ownerUserIds?: string[] }
): Promise<VdrDocument[]> {
  const { data: room } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id')
    .eq('id', opts.roomId)
    .maybeSingle();
  if (!room || !vdrOwnerAllowed(String(room.owner_user_id || ''), opts)) {
    throw new DomainError('not_found', 'VDR room not found', 404);
  }
  const { data } = await admin
    .from('vdr_documents')
    .select('id, room_id, title, storage_key, created_at')
    .eq('room_id', opts.roomId)
    .order('created_at', { ascending: false });
  return (data || []) as VdrDocument[];
}

export async function redeemVdrShareToken(rawToken: string): Promise<{
  room: Pick<VdrRoom, 'id' | 'title' | 'nda_required' | 'watermark' | 'status'>;
  documents: Array<Pick<VdrDocument, 'id' | 'title' | 'created_at'>> | [];
  ndaAccepted: boolean;
  expiresAt: string;
  tokenPrefix: string;
  ownerUserId: string;
  watermark: boolean;
}> {
  const token = String(rawToken || '').trim();
  if (!token.startsWith('vdr_') || token.length < 16) {
    throw new DomainError('validation', 'Share token is invalid', 400);
  }
  const { withPgClient } = await import('@/lib/db/pgFallback');
  const hashed = hashToken(token);
  const prefix = token.slice(0, 10);
  const row = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT l.id::text AS link_id, l.token_hash, l.token_prefix, l.expires_at, l.nda_accepted_at, l.revoked_at, l.watermark,
              r.id::text AS room_id, r.title, r.nda_required, r.status, r.owner_user_id::text AS owner_user_id
         FROM public.vdr_share_links l
         JOIN public.vdr_rooms r ON r.id = l.room_id
        WHERE l.token_prefix = $1
        LIMIT 8`,
      [prefix]
    );
    const match = (res.rows || []).find((candidate: Record<string, unknown>) =>
      hashesEqual(String(candidate.token_hash || ''), hashed)
    );
    return match as Record<string, unknown> | undefined;
  });
  if (!row) throw new DomainError('not_found', 'Share link not found', 404);
  if (row.revoked_at) throw new DomainError('not_found', 'Share link not found', 404);
  if (Date.parse(String(row.expires_at)) <= Date.now()) {
    throw new DomainError('validation', 'Share link has expired', 410);
  }
  const ndaRequired = row.nda_required !== false;
  const ndaAccepted = Boolean(row.nda_accepted_at) || !ndaRequired;
  let documents: Array<Pick<VdrDocument, 'id' | 'title' | 'created_at'>> = [];
  if (ndaAccepted) {
    documents = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id::text AS id, title, created_at
           FROM public.vdr_documents
          WHERE room_id = $1
          ORDER BY created_at DESC
          LIMIT 100`,
        [row.room_id]
      );
      return (res.rows || []) as Array<Pick<VdrDocument, 'id' | 'title' | 'created_at'>>;
    });
  }
  return {
    room: {
      id: String(row.room_id),
      title: String(row.title),
      nda_required: ndaRequired,
      watermark: row.watermark !== false,
      status: String(row.status || 'active'),
    },
    documents,
    ndaAccepted,
    expiresAt: String(row.expires_at),
    tokenPrefix: String(row.token_prefix || token.slice(0, 10)),
    ownerUserId: String(row.owner_user_id || ''),
    watermark: row.watermark !== false,
  };
}

export async function loadVdrShareDocument(
  rawToken: string,
  documentId: string
): Promise<{
  title: string;
  storageKey: string | null;
  ownerUserId: string;
  watermark: boolean;
  tokenPrefix: string;
  roomId: string;
}> {
  const redeemed = await redeemVdrShareToken(rawToken);
  if (!redeemed.ndaAccepted) {
    throw new DomainError('forbidden', 'NDA acceptance is required', 403);
  }
  if (redeemed.room.status && redeemed.room.status !== 'active') {
    throw new DomainError('not_found', 'Share link not found', 404);
  }
  const id = String(documentId || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    throw new DomainError('validation', 'Document id is required', 400);
  }
  const { withPgClient } = await import('@/lib/db/pgFallback');
  const doc = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT id::text AS id, title, storage_key, room_id::text AS room_id
         FROM public.vdr_documents
        WHERE id = $1 AND room_id = $2
        LIMIT 1`,
      [id, redeemed.room.id]
    );
    return res.rows?.[0] as Record<string, unknown> | undefined;
  });
  if (!doc) throw new DomainError('not_found', 'Document not found', 404);

  const acl = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT can_view, token_hash FROM public.vdr_document_acl WHERE document_id = $1`,
      [id]
    );
    return (res.rows || []) as Array<{ can_view?: boolean; token_hash?: string | null }>;
  }).catch(() => [] as Array<{ can_view?: boolean; token_hash?: string | null }>);
  if (acl.length) {
    const hashed = hashToken(String(rawToken).trim());
    const allowed = acl.some(
      (row) => row.can_view !== false && (!row.token_hash || hashesEqual(String(row.token_hash), hashed))
    );
    if (!allowed) throw new DomainError('forbidden', 'This document is not shared with this token', 403);
  }

  const { appendModuleAuditEvent } = await import('@/lib/audit/hashChain');
  await appendModuleAuditEvent({
    productId: 'vdr',
    roomId: redeemed.room.id,
    eventType: 'document.viewed',
    payload: { document_id: id, token_prefix: redeemed.tokenPrefix },
  });

  return {
    title: String(doc.title || 'document'),
    storageKey: doc.storage_key ? String(doc.storage_key) : null,
    ownerUserId: redeemed.ownerUserId,
    watermark: redeemed.watermark,
    tokenPrefix: redeemed.tokenPrefix,
    roomId: redeemed.room.id,
  };
}

export async function acceptVdrShareNda(rawToken: string): Promise<{ ndaAccepted: true }> {
  const redeemed = await redeemVdrShareToken(rawToken);
  const hashed = hashToken(String(rawToken).trim());
  const { withPgClient } = await import('@/lib/db/pgFallback');
  await withPgClient(async (client) => {
    await client.query(
      `UPDATE public.vdr_share_links
          SET nda_accepted_at = COALESCE(nda_accepted_at, now())
        WHERE token_hash = $1`,
      [hashed]
    );
  });
  void redeemed;
  return { ndaAccepted: true };
}
