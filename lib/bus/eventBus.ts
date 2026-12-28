/**
 * Platform message bus. Events persist in platform_bus_events, then SSE
 * subscribers on admin / reseller / portal can refresh without a full reload.
 * Automation rules subscribe here so every published event can fire actions.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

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
  if (opts?.skipAutomation || input.channel === 'automation') return;
  try {
    const { runAutomationForEvent } = await import('@/lib/automation/engine');
    await runAutomationForEvent(admin, {
      trigger: input.eventType,
      payload: {
        ...(input.payload || {}),
        recordId: input.recordId || undefined,
        modelId: input.modelId || undefined,
      },
    });
  } catch {
    /* automation tables exist after migration */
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
