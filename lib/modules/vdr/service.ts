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

export async function listVdrRooms(admin: SupabaseClient, ownerUserId: string): Promise<VdrRoom[]> {
  const { data } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id, title, nda_required, watermark, status, created_at')
    .eq('owner_user_id', ownerUserId)
    .order('created_at', { ascending: false })
    .limit(100);
  return (data || []) as VdrRoom[];
}

export async function addVdrDocument(
  admin: SupabaseClient,
  opts: { roomId: string; ownerUserId: string; title: string; storageKey?: string }
): Promise<VdrDocument> {
  const title = opts.title.trim();
  if (!title) throw new DomainError('validation', 'Document title is required');
  const { data: room } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id')
    .eq('id', opts.roomId)
    .maybeSingle();
  if (!room || room.owner_user_id !== opts.ownerUserId) {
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
  opts: { roomId: string; ownerUserId: string; expiresHours?: number }
): Promise<{ token: string; expiresAt: string }> {
  const { data: room } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id, watermark')
    .eq('id', opts.roomId)
    .maybeSingle();
  if (!room || room.owner_user_id !== opts.ownerUserId) {
    throw new DomainError('not_found', 'VDR room not found', 404);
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
  return { token: raw, expiresAt };
}

export async function listVdrDocuments(
  admin: SupabaseClient,
  opts: { roomId: string; ownerUserId: string }
): Promise<VdrDocument[]> {
  const { data: room } = await admin
    .from('vdr_rooms')
    .select('id, owner_user_id')
    .eq('id', opts.roomId)
    .maybeSingle();
  if (!room || room.owner_user_id !== opts.ownerUserId) {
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
}> {
  const token = String(rawToken || '').trim();
  if (!token.startsWith('vdr_') || token.length < 16) {
    throw new DomainError('validation', 'Share token is invalid', 400);
  }
  const { withPgClient } = await import('@/lib/db/pgFallback');
  const hashed = hashToken(token);
  const row = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT l.id::text AS link_id, l.expires_at, l.nda_accepted_at, l.revoked_at, l.watermark,
              r.id::text AS room_id, r.title, r.nda_required, r.status
         FROM public.vdr_share_links l
         JOIN public.vdr_rooms r ON r.id = l.room_id
        WHERE l.token_hash = $1
        LIMIT 1`,
      [hashed]
    );
    return res.rows?.[0] as Record<string, unknown> | undefined;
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
