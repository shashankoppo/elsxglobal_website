/**
 * Platform message bus. Events persist in platform_bus_events, then consumers
 * run automation, notifications, lifecycle audit, and in-process fan-out.
 * SSE subscribers on admin and portal refresh from the same table.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { dispatchBusConsumers } from '@/lib/bus/consumers';

export type BusAudience = 'staff' | 'user' | 'reseller';

export type BusEventInput = {
  channel: string;
  eventType: string;
  modelId?: string | null;
  recordId?: string | null;
  actorUserId?: string | null;
  audience?: BusAudience;
  payload?: Record<string, unknown>;
};

type BusClient = Pick<SupabaseClient, 'from'>;

export async function publishBusEvent(
  admin: BusClient,
  input: BusEventInput,
  opts?: { skipAutomation?: boolean }
): Promise<void> {
  let eventId: string | null = null;
  try {
    const inserted = await admin
      .from('platform_bus_events')
      .insert({
        channel: input.channel,
        event_type: input.eventType,
        model_id: input.modelId || null,
        record_id: input.recordId || null,
        actor_user_id: input.actorUserId || null,
        audience: input.audience || 'staff',
        payload: input.payload || {},
      })
      .select('id')
      .maybeSingle();
    eventId = inserted?.data?.id ? String(inserted.data.id) : null;
  } catch {
    try {
      await admin.from('platform_bus_events').insert({
        channel: input.channel,
        event_type: input.eventType,
        model_id: input.modelId || null,
        record_id: input.recordId || null,
        actor_user_id: input.actorUserId || null,
        audience: input.audience || 'staff',
        payload: input.payload || {},
      });
    } catch {
      /* table exists after migration */
    }
  }
  try {
    const { publishLive } = await import('@/lib/sync/hub');
    publishLive({
      id: eventId,
      channel: input.channel,
      eventType: input.eventType,
      recordId: input.recordId || null,
      userId: input.actorUserId || (typeof input.payload?.userId === 'string' ? input.payload.userId : null),
      payload: input.payload || {},
      at: new Date().toISOString(),
    });
  } catch {
    /* live fan-out is best-effort; SSE poll remains the durable path */
  }
  if (opts?.skipAutomation) return;
  try {
    await dispatchBusConsumers(admin, {
      id: eventId,
      channel: input.channel,
      eventType: input.eventType,
      modelId: input.modelId || null,
      recordId: input.recordId || null,
      userId: input.actorUserId || (typeof input.payload?.userId === 'string' ? input.payload.userId : null),
      audience: input.audience || 'staff',
      payload: input.payload || {},
    });
  } catch {
    /* consumers must not fail publish */
  }
}

export async function listBusEventsSince(
  admin: BusClient,
  sinceIso: string,
  limit = 50
): Promise<Array<Record<string, unknown>>> {
  try {
    const { data } = await admin
      .from('platform_bus_events')
      .select('id, channel, event_type, model_id, record_id, audience, payload, created_at')
      .gt('created_at', sinceIso)
      .order('created_at', { ascending: true })
      .limit(limit);
    return (data || []) as Array<Record<string, unknown>>;
  } catch {
    return [];
  }
}
