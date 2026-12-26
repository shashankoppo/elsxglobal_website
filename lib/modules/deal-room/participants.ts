import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ParticipantRole } from './types';
import { logDealActivity } from './activity';

function hashInvite(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function listParticipants(admin: SupabaseClient, roomId: string) {
  const { data } = await admin
    .from('deal_room_participants')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: true });
  return data || [];
}

export async function inviteParticipant(
  admin: SupabaseClient,
  input: {
    roomId: string;
    email: string;
    role?: ParticipantRole;
    invitedBy: string;
  }
) {
  const email = String(input.email || '')
    .trim()
    .toLowerCase();
  if (!email.includes('@')) throw new Error('Valid email required');

  const rawToken = `dri_${crypto.randomBytes(24).toString('hex')}`;
  const { data, error } = await admin
    .from('deal_room_participants')
    .upsert(
      {
        room_id: input.roomId,
        email,
        role: input.role || 'viewer',
        invite_status: 'pending',
        invited_by: input.invitedBy,
        invite_token_hash: hashInvite(rawToken),
        invite_token_prefix: rawToken.slice(0, 10),
      },
      { onConflict: 'room_id,email' }
    )
    .select('*')
    .single();
  if (error || !data) throw new Error('Invite failed');

  await logDealActivity(admin, {
    roomId: input.roomId,
    actorUserId: input.invitedBy,
    eventType: 'participant.invited',
    message: `Invited ${email} as ${input.role || 'viewer'}`,
  });
  return { ...data, invite_token: rawToken };
}

export async function acceptInvite(
  admin: SupabaseClient,
  input: {
    roomId: string;
    userId: string;
    email: string;
    acceptNda?: boolean;
    inviteToken?: string;
  }
) {
  const email = input.email.trim().toLowerCase();
  const { data: room } = await admin
    .from('deal_rooms')
    .select('id, nda_required')
    .eq('id', input.roomId)
    .maybeSingle();
  if (room?.nda_required && input.acceptNda !== true) {
    throw new Error('NDA acceptance is required');
  }
  const patch: Record<string, unknown> = {
    user_id: input.userId,
    invite_status: 'accepted',
  };
  if (input.acceptNda) {
    patch.nda_accepted_at = new Date().toISOString();
  }

  const { data: pending } = await admin
    .from('deal_room_participants')
    .select('id, invite_token_hash')
    .eq('room_id', input.roomId)
    .eq('email', email)
    .maybeSingle();
  const stored = String(pending?.invite_token_hash || '');
  if (stored) {
    const provided = String(input.inviteToken || '').trim();
    if (!provided) throw new Error('Invite token is required');
    const hashed = hashInvite(provided);
    const a = Buffer.from(hashed);
    const b = Buffer.from(stored);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new Error('Invite token is invalid');
    }
  }

  const { data, error } = await admin
    .from('deal_room_participants')
    .update(patch)
    .eq('room_id', input.roomId)
    .eq('email', email)
    .select('*')
    .maybeSingle();

  if (error || !data) throw new Error('Accept failed');

  await logDealActivity(admin, {
    roomId: input.roomId,
    actorUserId: input.userId,
    actorEmail: email,
    eventType: 'participant.accepted',
    message: `${email} joined the deal room`,
  });
  return data;
}
