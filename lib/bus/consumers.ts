import type { SupabaseClient } from '@supabase/supabase-js';
import { deskHref, isRuntimeEvent, type DeskEventInput } from '@/lib/bus/schema';

type BusClient = Pick<SupabaseClient, 'from'>;

export type StoredBusEvent = DeskEventInput & { id?: string | null };

async function recordDelivery(
  admin: BusClient,
  eventId: string | null | undefined,
  consumer: string,
  status: 'delivered' | 'failed',
  lastError?: string
) {
  if (!eventId) return;
  try {
    await admin.from('platform_bus_deliveries').upsert(
      {
        event_id: eventId,
        consumer,
        status,
        attempts: 1,
        last_error: lastError || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'event_id,consumer' }
    );
  } catch {
    /* deliveries table exists after migration */
  }
}

async function consumeAutomation(admin: BusClient, event: StoredBusEvent) {
  if (event.channel === 'automation') return;
  const { runAutomationForEvent } = await import('@/lib/automation/engine');
  await runAutomationForEvent(admin, {
    trigger: event.eventType,
    payload: {
      ...(event.payload || {}),
      recordId: event.recordId || undefined,
      modelId: event.modelId || undefined,
      userId: event.userId || undefined,
    },
  });
}

async function consumeNotification(admin: BusClient, event: StoredBusEvent) {
  if (!event.userId || isRuntimeEvent(event.eventType)) return;
  await admin.from('notifications').insert({
    user_id: event.userId,
    type: 'bus',
    title: event.eventType.replace(/[._]/g, ' '),
    message: `${event.channel} recorded ${event.eventType}.`,
    severity: 'info',
    href: deskHref(String(event.channel)),
    related_type: event.modelId || event.channel,
    related_id: event.recordId || null,
  });
}

async function consumeLifecycle(admin: BusClient, event: StoredBusEvent) {
  if (!event.userId || isRuntimeEvent(event.eventType)) return;
  await admin.from('account_lifecycle_events').insert({
    user_id: event.userId,
    journey: 'cloud',
    stage: event.eventType.slice(0, 80),
    actor: 'customer',
    note: `${event.channel} ${event.recordId || ''}`.trim().slice(0, 300),
  });
}

async function consumeInProcess(event: StoredBusEvent) {
  const { getEventTransport } = await import('@/lib/events/bus');
  const { deskEnvelope } = await import('@/lib/bus/schema');
  await getEventTransport().publish(deskEnvelope(event));
}

const CONSUMERS: Array<{ name: string; run: (admin: BusClient, event: StoredBusEvent) => Promise<void> }> = [
  { name: 'automation', run: consumeAutomation },
  { name: 'notification', run: consumeNotification },
  { name: 'lifecycle', run: consumeLifecycle },
  { name: 'inprocess', run: async (_admin, event) => consumeInProcess(event) },
];

export async function dispatchBusConsumers(admin: BusClient, event: StoredBusEvent): Promise<void> {
  for (const consumer of CONSUMERS) {
    try {
      await consumer.run(admin, event);
      await recordDelivery(admin, event.id, consumer.name, 'delivered');
    } catch (error) {
      await recordDelivery(
        admin,
        event.id,
        consumer.name,
        'failed',
        error instanceof Error ? error.message.slice(0, 300) : 'consumer failed'
      );
    }
  }
}

export async function drainFailedDeliveries(admin: BusClient, limit = 25): Promise<number> {
  try {
    const { data } = await admin
      .from('platform_bus_deliveries')
      .select('id, event_id, consumer, attempts')
      .eq('status', 'failed')
      .lt('attempts', 8)
      .limit(limit);
    const rows = (data || []) as Array<{ id: string; event_id: string; consumer: string; attempts: number }>;
    let processed = 0;
    for (const row of rows) {
      const { data: event } = await admin
        .from('platform_bus_events')
        .select('id, channel, event_type, model_id, record_id, actor_user_id, audience, payload')
        .eq('id', row.event_id)
        .maybeSingle();
      if (!event) continue;
      const payload = (event.payload || {}) as Record<string, unknown>;
      await dispatchBusConsumers(admin, {
        id: String(event.id),
        channel: String(event.channel),
        eventType: String(event.event_type),
        modelId: event.model_id ? String(event.model_id) : null,
        recordId: event.record_id ? String(event.record_id) : null,
        userId: String(payload.userId || event.actor_user_id || ''),
        audience: (event.audience as StoredBusEvent['audience']) || 'user',
        payload,
      });
      processed += 1;
    }
    return processed;
  } catch {
    return 0;
  }
}
