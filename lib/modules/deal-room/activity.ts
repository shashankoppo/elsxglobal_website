import type { SupabaseClient } from '@supabase/supabase-js';

export async function logDealActivity(
  admin: SupabaseClient,
  input: {
    roomId: string;
    actorUserId?: string | null;
    actorEmail?: string | null;
    eventType: string;
    message?: string;
    metadata?: Record<string, unknown>;
  }
) {
  await admin.from('deal_room_activity').insert({
    room_id: input.roomId,
    actor_user_id: input.actorUserId || null,
    actor_email: input.actorEmail || null,
    event_type: input.eventType,
    message: input.message || null,
    metadata: input.metadata || {},
  });
  const { appendModuleAuditEvent } = await import('@/lib/audit/hashChain');
  await appendModuleAuditEvent({
    productId: 'deal_room',
    roomId: input.roomId,
    eventType: input.eventType,
    payload: {
      actor_user_id: input.actorUserId || null,
      message: input.message || null,
    },
  });
}

export async function listDealActivity(admin: SupabaseClient, roomId: string, limit = 50) {
  const { data } = await admin
    .from('deal_room_activity')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return data || [];
}
