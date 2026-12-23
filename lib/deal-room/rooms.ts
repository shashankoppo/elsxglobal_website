import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import type { CreateDealRoomInput, DealRoom, DealRoomStatus } from '@/lib/deal-room/types';
import { logDealActivity } from '@/lib/deal-room/activity';

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${base || 'deal'}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function createDealRoom(
  admin: SupabaseClient,
  input: CreateDealRoomInput
): Promise<DealRoom> {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('title required');

  const row = {
    slug: slugify(title),
    title,
    summary: input.summary || null,
    kind: input.kind || 'general',
    status: 'active' as const,
    owner_user_id: input.ownerUserId,
    org_id: input.orgId || null,
    reseller_id: input.resellerId || null,
    partner_application_id: input.partnerApplicationId || null,
    quote_id: input.quoteId || null,
    private_offer_id: input.privateOfferId || null,
    amount_paise: input.amountPaise != null ? Math.round(input.amountPaise) : null,
    currency: 'INR',
    nda_required: input.ndaRequired !== false,
    nda_version: 'elsx-nda-2026-1',
  };

  const { data, error } = await admin.from('deal_rooms').insert(row).select('*').single();
  if (error || !data) throw new Error(error?.message || 'Deal room create failed');

  const ownerEmail = String(input.ownerEmail || '')
    .trim()
    .toLowerCase();
  if (ownerEmail.includes('@')) {
    await admin.from('deal_room_participants').insert({
      room_id: data.id,
      user_id: input.ownerUserId,
      email: ownerEmail,
      role: 'owner',
      invite_status: 'accepted',
      nda_accepted_at: new Date().toISOString(),
      invited_by: input.ownerUserId,
    });
  }

  for (const invite of input.inviteEmails || []) {
    const email = String(invite.email || '')
      .trim()
      .toLowerCase();
    if (!email || !email.includes('@')) continue;
    await admin.from('deal_room_participants').upsert(
      {
        room_id: data.id,
        email,
        role: invite.role || 'viewer',
        invite_status: 'pending',
        invited_by: input.ownerUserId,
      },
      { onConflict: 'room_id,email' }
    );
  }

  await logDealActivity(admin, {
    roomId: data.id,
    actorUserId: input.ownerUserId,
    eventType: 'room.created',
    message: `Deal room “${title}” opened`,
  });

  return data as DealRoom;
}

export async function listDealRoomsForUser(
  admin: SupabaseClient,
  userId: string,
  email?: string | null
): Promise<DealRoom[]> {
  const { data: owned } = await admin
    .from('deal_rooms')
    .select('*')
    .eq('owner_user_id', userId)
    .neq('status', 'archived')
    .order('updated_at', { ascending: false })
    .limit(100);

  const { data: parts } = await admin
    .from('deal_room_participants')
    .select('room_id, invite_status')
    .or(
      email
        ? `user_id.eq.${userId},email.eq.${email.toLowerCase()}`
        : `user_id.eq.${userId}`
    )
    .in('invite_status', ['pending', 'accepted'])
    .limit(200);

  const partIds = (parts || []).map((p) => p.room_id).filter(Boolean);
  let participated: DealRoom[] = [];
  if (partIds.length) {
    const { data } = await admin
      .from('deal_rooms')
      .select('*')
      .in('id', partIds)
      .neq('status', 'archived');
    participated = (data as DealRoom[]) || [];
  }

  const map = new Map<string, DealRoom>();
  for (const r of [...((owned as DealRoom[]) || []), ...participated]) {
    map.set(r.id, r);
  }
  return Array.from(map.values()).sort((a, b) =>
    String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at))
  );
}

export async function getDealRoom(
  admin: SupabaseClient,
  idOrSlug: string
): Promise<DealRoom | null> {
  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrSlug);
  const q = admin.from('deal_rooms').select('*');
  const { data } = isUuid
    ? await q.eq('id', idOrSlug).maybeSingle()
    : await q.eq('slug', idOrSlug).maybeSingle();
  return (data as DealRoom) || null;
}

export async function updateDealRoomStatus(
  admin: SupabaseClient,
  roomId: string,
  status: DealRoomStatus,
  actorUserId: string
): Promise<DealRoom> {
  const { data, error } = await admin
    .from('deal_rooms')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', roomId)
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Status update failed');
  await logDealActivity(admin, {
    roomId,
    actorUserId,
    eventType: 'room.status',
    message: `Status → ${status}`,
  });
  return data as DealRoom;
}

export async function userCanAccessRoom(
  admin: SupabaseClient,
  room: DealRoom,
  userId: string,
  email?: string | null
): Promise<boolean> {
  if (room.owner_user_id === userId) return true;
  const { data } = await admin
    .from('deal_room_participants')
    .select('id')
    .eq('room_id', room.id)
    .in('invite_status', ['pending', 'accepted'])
    .or(email ? `user_id.eq.${userId},email.eq.${email.toLowerCase()}` : `user_id.eq.${userId}`)
    .maybeSingle();
  return Boolean(data);
}

export async function getViewerMembership(
  admin: SupabaseClient,
  roomId: string,
  userId: string,
  email?: string | null
) {
  const { data } = await admin
    .from('deal_room_participants')
    .select('*')
    .eq('room_id', roomId)
    .or(email ? `user_id.eq.${userId},email.eq.${email.toLowerCase()}` : `user_id.eq.${userId}`)
    .maybeSingle();
  return data;
}
