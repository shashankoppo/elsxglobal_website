export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  BROKER_ABSENT,
  MAX_MESSAGE_ROWS,
  QUEUE_MESSAGE_TABLE,
  backendCopy,
  catalogPlans,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  messagePreview,
  messagesCopy,
  recordedBrokerName,
  runtimeStatusLabel,
  sanitizeDeadLetterName,
  sanitizeDurable,
  sanitizeMaxLength,
  sanitizeQueueName,
  type QueueMessageRow,
} from '@/lib/queues/inventory';

export interface CloudQueue {
  id: string;
  name: string;
  durable: boolean;
  maxLength: number | null;
  deadLetterQueue: string | null;
  inventoryStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  brokerName: string | null;
  vhost: string | null;
  createdAt: string;
  messagesAvailable: null;
  messagesInFlight: null;
  consumerLag: null;
  throughput: null;
}

type QueueRow = {
  id: string;
  user_id?: string | null;
  name: string;
  durable?: boolean | null;
  max_length?: number | null;
  dlx_name?: string | null;
  status?: string | null;
  rabbitmq_queue_name?: string | null;
  vhost?: string | null;
  created_at?: string | null;
};

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

const QUEUE_SELECT = 'id, user_id, name, durable, max_length, dlx_name, status, rabbitmq_queue_name, vhost, created_at';

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That queue name is already recorded.';
  return 'The queue record was not saved.';
}

function mapQueue(row: QueueRow, live = false): CloudQueue {
  const status = inventoryStatus(row.status);
  const brokerName = recordedBrokerName(row.rabbitmq_queue_name);
  const maxLength = Number(row.max_length);
  return {
    id: String(row.id),
    name: String(row.name || ''),
    durable: row.durable !== false,
    maxLength: Number.isFinite(maxLength) && maxLength > 0 ? maxLength : null,
    deadLetterQueue: row.dlx_name ? String(row.dlx_name) : null,
    inventoryStatus: status,
    inventoryStatusLabel: inventoryStatusLabel(status, brokerName),
    runtimeStatusLabel: runtimeStatusLabel(live),
    brokerName,
    vhost: row.vhost ? String(row.vhost) : null,
    createdAt: String(row.created_at || ''),
    messagesAvailable: null,
    messagesInFlight: null,
    consumerLag: null,
    throughput: null,
  };
}

async function ownedQueue(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  key: string,
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  let query = supabase.from('cloud_queues').select(QUEUE_SELECT).in('user_id', ids);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const { data, error } = await query.maybeSingle();
  return { data: (data as QueueRow | null) || null, error };
}

async function loadMessages(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  queueId: string,
): Promise<{ tableAvailable: boolean; rows: QueueMessageRow[] }> {
  const { data, error } = await supabase
    .from(QUEUE_MESSAGE_TABLE)
    .select('id, body, payload, created_at')
    .eq('user_id', userId)
    .eq('queue_id', queueId)
    .order('created_at', { ascending: false })
    .limit(MAX_MESSAGE_ROWS);
  if (error) return { tableAvailable: false, rows: [] };
  const rows = (data || []).map((row) => ({
    id: String(row.id),
    preview: messagePreview(row.body ?? row.payload ?? ''),
    createdAt: String(row.created_at || ''),
  }));
  return { tableAvailable: true, rows };
}

function intentFor(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  intentId?: string,
): ActionIntent {
  const safeId =
    intentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)
      ? intentId
      : crypto.randomUUID();
  return {
    intentId: safeId,
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_developer'] },
    targetService: 'compute',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${safeId}`,
    createdAt: new Date().toISOString(),
  };
}

async function gatewayOrContinue(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions,
) {
  const result = await processActionIntent(intentFor(userId, verb, resourceUri, parameters, options?.intentId), {
    confirmationToken: options?.confirmationToken,
    stepUpAuthToken: options?.stepUpAuthToken,
  });
  if (result.status !== 'executed') {
    return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  }
  return { result };
}

function listPayload(rows: QueueRow[], live = false) {
  const queues = rows.map((row) => mapQueue(row, live));
  return {
    queues,
    stats: {
      totalQueues: queues.length,
      broker: live ? 'reachable' : 'not_configured',
      totalMessagesAvailable: null,
      totalMessagesInFlight: null,
      consumerLag: null,
      throughput: null,
    },
    catalog: { plans: catalogPlans() },
    backend: backendCopy(),
    broker: live
      ? {
          configured: true,
          reachable: true,
          available: true,
          title: 'Queue broker answered',
          detail:
            'A configured broker answered a health probe. Throughput and consumer lag are still not published.',
        }
      : BROKER_ABSENT,
    honesty:
      'This desk is account inventory. It does not provide SQS or Cloudflare Queues parity, live throughput, or consumer lag.',
  };
}

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to read queues.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'queues');
    if (unpaid) return unpaid;

    const { searchParams } = new URL(req.url);
    const queueKey =
      searchParams.get('id') || searchParams.get('queueId') || searchParams.get('name') || searchParams.get('queue');

    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const { data, error } = await supabase
      .from('cloud_queues')
      .select(QUEUE_SELECT)
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Queues could not be read.', { status: 503 });

    const rows = (data || []) as QueueRow[];
    const { probeQueueBroker } = await import('@/lib/admin/queuesDesk');
    const probe = await probeQueueBroker();
    const live = probe.configured && probe.reachable && !probe.loopback;
    const payload = listPayload(rows, live);

    if (queueKey) {
      const match = rows.find((row) => row.id === queueKey || row.name === queueKey);
      if (!match) return err('NOT_FOUND', 'Queue not found.', { status: 404 });
      const messages = await loadMessages(supabase, String(match.user_id || user.id), match.id);
      return ok({
        ...payload,
        queue: mapQueue(match),
        messages: messages.rows,
        messagesStatus: messagesCopy(messages.tableAvailable, messages.rows.length),
      });
    }

    return ok(payload);
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    const body = parsed as Record<string, unknown>;
    const action = String(body.action || (body.name || body.queueName ? 'create_queue' : '')).toLowerCase();
    const options = (body.options || {}) as GatewayOptions;

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to change queues.', { status: 401 });
    if (body.intent) {
      return err('BAD_REQUEST', 'Submit queue actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    if (
      action === 'publish' ||
      action === 'publish_message' ||
      action === 'purge' ||
      action === 'consume' ||
      action === 'ack'
    ) {
      const { probeQueueBroker } = await import('@/lib/admin/queuesDesk');
      const probe = await probeQueueBroker();
      if (!(probe.configured && probe.reachable && !probe.loopback)) {
        return err(
          'BROKER_NOT_CONFIGURED',
          'A queue broker is not configured. Nothing was delivered, consumed, or purged.',
          { status: 503 },
        );
      }
      if (action === 'publish' || action === 'publish_message') {
        const queueName = sanitizeQueueName(body.name || body.queueName || body.queue);
        if (!queueName) return err('BAD_REQUEST', 'Queue name is required to publish.', { status: 400 });
        const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
        const { data: owned } = await supabase
          .from('cloud_queues')
          .select('id, user_id, name, rabbitmq_queue_name')
          .in('user_id', ownerIds)
          .eq('name', queueName)
          .maybeSingle();
        if (!owned) return err('NOT_FOUND', 'Queue not found.', { status: 404 });
        const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(owned.user_id || user.id));
        if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
        const { RabbitMQClient } = await import('@/lib/queue/rabbitmq');
        const broker = new RabbitMQClient();
        const published = await broker.publishMessage(
          String(owned.rabbitmq_queue_name || owned.name),
          (body.message as string | Record<string, unknown>) || ''
        );
        if (!published.success || !published.data?.routed) {
          return err('UNAVAILABLE', 'The broker did not accept that message.', { status: 503 });
        }
        return ok({ published: true, routed: true });
      }
      return err(
        'BROKER_NOT_CONFIGURED',
        'Consume, ack, and purge stay unavailable until a dedicated consumer path is attached.',
        { status: 503 },
      );
    }

    if (action === 'create_queue' || action === 'create') {
      const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
      const blocked = await blockIfUnpaidCreate(user, 'create_queue', { category: 'queues' });
      if (blocked) return blocked;

      const name = sanitizeQueueName(body.name || body.queueName);
      if (!name) {
        return err('BAD_REQUEST', 'Queue name must be 2–63 characters of letters, numbers, or hyphens.', { status: 400 });
      }
      const dlx = sanitizeDeadLetterName(body.dlxName || body.deadLetterQueue || body.dlx_name);
      if (dlx === null) {
        return err('BAD_REQUEST', 'Dead-letter name must be 2–63 characters of letters, numbers, or hyphens.', {
          status: 400,
        });
      }
      const maxLength = sanitizeMaxLength(body.maxLength ?? body.max_length);
      if (maxLength === null) {
        return err('BAD_REQUEST', 'Max length must be a whole number between 1 and 1,000,000.', { status: 400 });
      }
      const durable = sanitizeDurable(body.durable);

      const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      const ownerId = created.ownerId;

      const { data: existing } = await supabase
        .from('cloud_queues')
        .select('id')
        .eq('user_id', ownerId)
        .eq('name', name)
        .maybeSingle();
      if (existing) return err('CONFLICT', 'That queue name is already on this account.', { status: 409 });

      const gateway = await gatewayOrContinue(
        user.id,
        'create',
        `compute://queues/${name}`,
        { name, durable, maxLength: maxLength ?? null, dlxName: dlx ?? null },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { data: inserted, error: insertError } = await supabase
        .from('cloud_queues')
        .insert({
          user_id: ownerId,
          tenant_id: ownerId,
          name,
          durable,
          max_length: maxLength ?? null,
          dlx_name: dlx ?? null,
          status: 'active',
        })
        .select(QUEUE_SELECT)
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }

      return ok({
        status: 'executed',
        queue: mapQueue(inserted as QueueRow),
        message: 'The queue name was recorded. No broker is attached, so messages are not delivered.',
        gateway: gateway.result,
        broker: BROKER_ABSENT,
      });
    }

    if (action === 'delete_queue' || action === 'delete') {
      const id = String(body.id || body.queueId || body.name || '');
      if (!id) return err('BAD_REQUEST', 'Queue ID is required for deletion.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: existing, error: readError } = await ownedQueue(supabase, ownerIds, id);
      if (readError) return err('PERSIST_FAILED', 'The queue could not be read.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Queue not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(existing.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });

      const gateway = await gatewayOrContinue(
        user.id,
        'delete',
        `compute://queues/${existing.id}`,
        { queueId: existing.id },
        options,
      );
      if ('pending' in gateway && gateway.pending) return gateway.pending;

      const { error } = await supabase.from('cloud_queues').delete().eq('id', existing.id).eq('user_id', String(existing.user_id || user.id));
      if (error) return err('PERSIST_FAILED', 'The queue record was not deleted.', { status: 503 });
      return ok({
        status: 'executed',
        message: 'Queue record deleted. No broker was attached.',
        gateway: gateway.result,
      });
    }

    return err('BAD_REQUEST', `Unsupported action: ${action || 'none'}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('queueId') || searchParams.get('name') || body.id || body.queueId || '');
    if (!id) return err('BAD_REQUEST', 'Queue ID is required for deletion.', { status: 400 });

    const fake = new NextRequest(req.url, {
      method: 'POST',
      headers: (() => { const h = new Headers(req.headers); h.set('Content-Type', 'application/json'); return h; })(),
      body: JSON.stringify({ action: 'delete_queue', id, options: body.options }),
    });
    return POST(fake);
  } catch {
    return err('INTERNAL_ERROR', 'The queue could not be deleted.', { status: 500 });
  }
}
