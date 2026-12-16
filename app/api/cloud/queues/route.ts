export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';

export interface CloudQueue {
  id: string;
  name: string;
  messagesAvailable: null;
  messagesInFlight: null;
  messagesDelayed: null;
  deliveryDelaySeconds: null;
  maxRetries: null;
  deadLetterQueue: string | null;
  durable: boolean;
  status: string;
  broker: 'not_configured';
  createdAt: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string) {
  return UUID_RE.test(value);
}

function mapQueue(row: Record<string, unknown>): CloudQueue {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    messagesAvailable: null,
    messagesInFlight: null,
    messagesDelayed: null,
    deliveryDelaySeconds: null,
    maxRetries: null,
    deadLetterQueue: row.dlx_name ? String(row.dlx_name) : null,
    durable: row.durable !== false,
    status: String(row.status || 'active'),
    broker: 'not_configured',
    createdAt: String(row.created_at || ''),
  };
}

async function sessionUser() {
  const supabase = createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function GET(req: NextRequest) {
  try {
    const queueId = new URL(req.url).searchParams.get('id') || new URL(req.url).searchParams.get('queueId') || new URL(req.url).searchParams.get('name');
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to read queues.', { status: 401 });

    const { data, error } = await supabase
      .from('cloud_queues')
      .select('id, name, dlx_name, durable, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Queues could not be read.', { status: 503 });
    const queues = (data || []).map((row) => mapQueue(row as Record<string, unknown>));

    if (queueId) {
      const queue = queues.find((item) => item.id === queueId || item.name === queueId);
      if (!queue) return err('NOT_FOUND', 'Queue not found.', { status: 404 });
      return ok({ queue, user: { id: user.id, email: user.email } });
    }

    return ok({
      queues,
      stats: {
        totalQueues: queues.length,
        broker: 'not_configured',
        totalMessagesInFlight: null,
        totalMessagesAvailable: null,
      },
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'create_queue', name, queueName, queueId, options = {}, intent } = body;
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to change queues.', { status: 401 });

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || action, {
      category: 'queues',
    });
    if (blocked) return blocked;
    if (intent) return ok(await processActionIntent(intent as ActionIntent, options));

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    if (action === 'publish' || action === 'publish_message' || action === 'purge') {
      return err('BROKER_NOT_CONFIGURED', 'A queue broker is not configured. Nothing was delivered or purged.', { status: 503 });
    }

    if (action === 'create_queue' || action === 'create') {
      const finalName = String(name || queueName || '').trim();
      if (!finalName) return err('BAD_REQUEST', 'Queue name is required.', { status: 400 });
      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_developer'] },
        targetService: 'compute',
        actionVerb: 'create',
        resourceUri: `compute://queues/${finalName}`,
        parameters: { name: finalName },
        idempotencyKey: `queue_create_${Date.now()}_${finalName}`,
        createdAt: new Date().toISOString(),
      };
      const gatewayResult = await processActionIntent(actionIntent, {
        ...options,
        tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
      });
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const maxLength = body.maxLength ?? body.max_length;
      const dlx = body.dlxName || body.deadLetterQueue || body.dlx_name || null;
      const { data: inserted, error: insertError } = await supabase
        .from('cloud_queues')
        .insert({
          user_id: user.id,
          tenant_id: tenantId,
          name: finalName,
          durable: body.durable !== false,
          max_length: Number.isFinite(Number(maxLength)) ? Number(maxLength) : null,
          dlx_name: dlx ? String(dlx) : null,
          status: 'active',
        })
        .select('id, name, dlx_name, durable, status, created_at')
        .single();
      if (insertError || !inserted) {
        return err('PERSIST_FAILED', insertError?.code === '23505' ? 'That name is already recorded.' : 'The queue was not saved.', { status: 503 });
      }
      return ok({
        status: 'executed',
        queue: mapQueue(inserted as Record<string, unknown>),
        message: 'The queue name was recorded. No broker is attached, so messages are not delivered.',
        gateway: gatewayResult,
      });
    }

    if (queueId && !name) {
      return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
    }
    return err('BAD_REQUEST', `Unsupported action: ${action}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(searchParams.get('id') || searchParams.get('queueId') || searchParams.get('name') || body.id || body.queueId || '');
    const options = body.options || {};
    if (!id) return err('BAD_REQUEST', 'Queue ID is required for deletion.', { status: 400 });

    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete a queue.', { status: 401 });
    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_admin'] },
      targetService: 'compute',
      actionVerb: 'delete',
      resourceUri: `compute://queues/${id}`,
      parameters: { queueId: id },
      idempotencyKey: `queue_del_${Date.now()}_${id}`,
      createdAt: new Date().toISOString(),
    };
    const gatewayResult = await processActionIntent(actionIntent, {
      ...options,
      tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
    });
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    let query = supabase.from('cloud_queues').delete().eq('user_id', user.id);
    query = isUuid(id) ? query.eq('id', id) : query.eq('name', id);
    const { data, error } = await query.select('id');
    if (error) return err('PERSIST_FAILED', 'The queue was not deleted.', { status: 503 });
    if (!data || data.length === 0) return err('NOT_FOUND', 'Queue not found.', { status: 404 });
    return ok({ message: 'Queue record deleted. No broker was attached.', gateway: gatewayResult });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}
