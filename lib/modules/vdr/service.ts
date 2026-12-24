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
