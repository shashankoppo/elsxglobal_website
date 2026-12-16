export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';

export interface KvNamespace {
  id: string;
  name: string;
  description: string | null;
  entryCount: number;
  sizeBytes: number | null;
  createdAt: string;
}

export interface KvEntry {
  key: string;
  value: string;
  ttlSeconds?: number | null;
  expiresAt?: string | null;
  updatedAt: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string) {
  return UUID_RE.test(value);
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That name is already recorded.';
  return 'The record was not saved.';
}

async function sessionUser() {
  const supabase = createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

async function ownedNamespace(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  key: string,
) {
  let query = supabase.from('cloud_kv_namespaces').select('id, name, description, created_at').eq('user_id', userId);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const { data, error } = await query.maybeSingle();
  return { data, error };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const namespaceId = searchParams.get('namespace') || searchParams.get('namespaceId');
    const key = searchParams.get('key');
    const prefix = searchParams.get('prefix');
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to read key-value data.', { status: 401 });

    if (namespaceId) {
      const { data: namespace, error: nsError } = await ownedNamespace(supabase, user.id, namespaceId);
      if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
      if (!namespace) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });

      if (key) {
        const { data, error } = await supabase
          .from('cloud_kv_entries')
          .select('key, value, expires_at, updated_at')
          .eq('namespace_id', namespace.id)
          .eq('key', key)
          .maybeSingle();
        if (error) return err('PERSIST_FAILED', 'The key could not be read.', { status: 503 });
        if (!data) return err('NOT_FOUND', `Key '${key}' was not found.`, { status: 404 });
        return ok({
          key: data.key,
          value: data.value,
          expiresAt: data.expires_at,
          updatedAt: data.updated_at,
        });
      }

      let query = supabase
        .from('cloud_kv_entries')
        .select('key, value, expires_at, updated_at')
        .eq('namespace_id', namespace.id);
      if (prefix) query = query.ilike('key', `${prefix}%`);
      const { data, error } = await query.order('created_at', { ascending: false }).limit(100);
      if (error) return err('PERSIST_FAILED', 'Keys could not be read.', { status: 503 });
      const entries: KvEntry[] = (data || []).map((row) => ({
        key: row.key,
        value: row.value,
        expiresAt: row.expires_at,
        updatedAt: row.updated_at,
      }));
      return ok({
        namespace: namespace.id,
        keys: entries.map((entry) => entry.key),
        entries,
        count: entries.length,
      });
    }

    const { data: rows, error } = await supabase
      .from('cloud_kv_namespaces')
      .select('id, name, description, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Namespaces could not be read.', { status: 503 });

    const namespaces: KvNamespace[] = [];
    for (const row of rows || []) {
      const { count } = await supabase
        .from('cloud_kv_entries')
        .select('id', { count: 'exact', head: true })
        .eq('namespace_id', row.id);
      namespaces.push({
        id: row.id,
        name: row.name,
        description: row.description,
        entryCount: count || 0,
        sizeBytes: null,
        createdAt: row.created_at,
      });
    }

    return ok({
      namespaces,
      stats: { totalNamespaces: namespaces.length },
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'put', namespaceId, namespace, name, key, value, ttl, ttlSeconds, options = {}, intent } = body;
    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to change key-value data.', { status: 401 });

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, intent?.actionVerb || action, {
      category: 'kv_store',
    });
    if (blocked) return blocked;
    if (intent) return ok(await processActionIntent(intent as ActionIntent, options));

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;

    if (action === 'create_namespace') {
      const nsName = String(name || namespace || namespaceId || '').trim();
      if (!nsName) return err('BAD_REQUEST', 'Namespace name is required.', { status: 400 });
      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_developer'] },
        targetService: 'storage',
        actionVerb: 'create',
        resourceUri: `storage://kv/namespaces/${nsName}`,
        parameters: { name: nsName },
        idempotencyKey: `kv_ns_create_${Date.now()}_${nsName}`,
        createdAt: new Date().toISOString(),
      };
      const gatewayResult = await processActionIntent(actionIntent, {
        ...options,
        tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
      });
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const { data: inserted, error: insertError } = await supabase
        .from('cloud_kv_namespaces')
        .insert({
          user_id: user.id,
          name: nsName,
          description: body.description ? String(body.description) : null,
        })
        .select('id, name, description, created_at')
        .single();
      if (insertError || !inserted) {
        return err('PERSIST_FAILED', persistMessage(insertError?.code), { status: 503 });
      }
      return ok({
        status: 'executed',
        namespace: {
          id: inserted.id,
          name: inserted.name,
          description: inserted.description,
          entryCount: 0,
          sizeBytes: null,
          createdAt: inserted.created_at,
        },
        gateway: gatewayResult,
      });
    }

    if (action === 'put' || action === 'set') {
      const nsKey = String(namespaceId || namespace || name || '');
      if (!nsKey || !key || value === undefined) {
        return err('BAD_REQUEST', 'namespaceId, key, and value are required.', { status: 400 });
      }
      const { data: owned, error: nsError } = await ownedNamespace(supabase, user.id, nsKey);
      if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
      if (!owned) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });

      const effectiveTtl = Number(ttlSeconds ?? ttl ?? 0);
      const strVal = typeof value === 'object' ? JSON.stringify(value) : String(value);
      const expiresAt = effectiveTtl > 0 ? new Date(Date.now() + effectiveTtl * 1000).toISOString() : null;
      const actionIntent: ActionIntent = {
        intentId: crypto.randomUUID(),
        actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_developer'] },
        targetService: 'storage',
        actionVerb: 'insert',
        resourceUri: `storage://kv/namespaces/${owned.id}/entries/${key}`,
        parameters: { namespaceId: owned.id, key },
        idempotencyKey: `kv_put_${Date.now()}_${key}`,
        createdAt: new Date().toISOString(),
      };
      const gatewayResult = await processActionIntent(actionIntent, {
        ...options,
        tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
      });
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const { error: upsertError } = await supabase.from('cloud_kv_entries').upsert(
        {
          namespace_id: owned.id,
          user_id: user.id,
          key: String(key),
          value: strVal,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'namespace_id,key' },
      );
      if (upsertError) return err('PERSIST_FAILED', 'The key was not saved.', { status: 503 });
      return ok({ status: 'executed', key, namespaceId: owned.id, gateway: gatewayResult });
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
    const namespaceId = String(searchParams.get('namespace') || searchParams.get('namespaceId') || body.namespaceId || body.namespace || '');
    const key = searchParams.get('key') || body.key;
    const options = body.options || {};
    if (!namespaceId) return err('BAD_REQUEST', 'Namespace ID is required.', { status: 400 });

    const { supabase, user } = await sessionUser();
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete key-value data.', { status: 401 });
    const { data: owned, error: nsError } = await ownedNamespace(supabase, user.id, namespaceId);
    if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
    if (!owned) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    const actionIntent: ActionIntent = {
      intentId: crypto.randomUUID(),
      actor: { id: user.id, type: 'user', tenantId, roles: ['tenant_developer'] },
      targetService: 'storage',
      actionVerb: 'delete',
      resourceUri: key ? `storage://kv/namespaces/${owned.id}/entries/${key}` : `storage://kv/namespaces/${owned.id}`,
      parameters: { namespaceId: owned.id, key },
      idempotencyKey: `kv_del_${Date.now()}_${owned.id}_${key || 'all'}`,
      createdAt: new Date().toISOString(),
    };
    const gatewayResult = await processActionIntent(actionIntent, {
      ...options,
      tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
    });
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    if (key) {
      const { error } = await supabase.from('cloud_kv_entries').delete().eq('namespace_id', owned.id).eq('key', key);
      if (error) return err('PERSIST_FAILED', 'The key was not deleted.', { status: 503 });
      return ok({ message: 'Key deleted.', gateway: gatewayResult });
    }

    const { error: entriesError } = await supabase.from('cloud_kv_entries').delete().eq('namespace_id', owned.id);
    if (entriesError) return err('PERSIST_FAILED', 'Namespace entries were not deleted.', { status: 503 });
    const { error } = await supabase.from('cloud_kv_namespaces').delete().eq('id', owned.id).eq('user_id', user.id);
    if (error) return err('PERSIST_FAILED', 'The namespace was not deleted.', { status: 503 });
    return ok({ message: 'Namespace deleted.', gateway: gatewayResult });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}
