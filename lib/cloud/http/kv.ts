export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
  refuseUnlessCloudOperator,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import {
  MAX_LIST_KEYS,
  escapeLikePrefix,
  expiresAtFromTtl,
  formatBytes,
  isExpired,
  remainingTtlSeconds,
  sanitizeKeyPrefix,
  sanitizeKvKey,
  sanitizeKvValue,
  sanitizeNamespaceDescription,
  sanitizeNamespaceName,
  sanitizeTtlSeconds,
  utf8Bytes,
  valuePreview,
} from '@/lib/kv/keys';

export interface KvNamespace {
  id: string;
  name: string;
  description: string | null;
  entryCount: number;
  sizeBytes: number;
  sizeLabel: string;
  createdAt: string;
}

export interface KvEntry {
  key: string;
  value: string;
  preview: string;
  sizeBytes: number;
  ttlSeconds: number | null;
  expiresAt: string | null;
  updatedAt: string;
}

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
  tenantPolicyOverrides?: Array<{ tenantId: string; enforceTier: 1 }>;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string) {
  return UUID_RE.test(value);
}

function persistMessage(code?: string) {
  if (code === '23505') return 'That name is already recorded.';
  return 'The record was not saved.';
}

function cacheStoreName() {
  const redis = String(process.env.REDIS_URL || '').trim();
  const valkey = String(process.env.VALKEY_URL || '').trim();
  if (valkey && !redis) return 'Valkey';
  if (redis || valkey) return redis ? 'Redis' : 'Valkey';
  return null;
}

async function backendCopy() {
  const cacheName = cacheStoreName();
  const { redisConfigured } = await import('@/lib/oss/redis');
  const cacheConfigured = Boolean(cacheName) && redisConfigured();
  let reachable: boolean | null = null;
  if (cacheConfigured) {
    try {
      const { redisKvReady } = await import('@/lib/kv/redisKv');
      reachable = await redisKvReady();
    } catch {
      reachable = false;
    }
  } else if (cacheName) {
    reachable = false;
  }

  const store = reachable === true && cacheName ? cacheName : 'Postgres';
  const mode = !cacheName
    ? 'Postgres inventory'
    : reachable
      ? `${cacheName} preferred`
      : `${cacheName} unreachable`;

  return {
    configured: true,
    store,
    mode,
    reachable,
    title: reachable === true && cacheName ? `${cacheName} key-value adapter` : 'Account key-value inventory',
    detail: reachable === true && cacheName
      ? 'Key reads prefer Valkey or Redis when it answers. Namespace metadata and the Postgres entry table remain the fallback. This is not a globally replicated edge KV.'
      : cacheName
        ? 'A Valkey or Redis URL is set, but the cache did not answer. Namespaces and keys stay on the platform Postgres inventory until the cache is reachable. This is not a globally replicated edge KV.'
        : 'Namespaces and keys are stored for this signed-in account. TTL uses the expires_at column when you set one. This is inventory CRUD on the platform database. It is not a globally replicated edge KV, and it does not publish latency maps.',
  };
}

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

async function ownedNamespace(
  supabase: ReturnType<typeof createServerClient>,
  userIds: string | string[],
  key: string,
) {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  let query = supabase.from('cloud_kv_namespaces').select('id, user_id, name, description, created_at').in('user_id', ids);
  query = isUuid(key) ? query.eq('id', key) : query.eq('name', key);
  const { data, error } = await query.maybeSingle();
  return { data, error };
}

function mapEntry(row: { key: string; value: string; expires_at?: string | null; updated_at?: string | null }): KvEntry {
  const value = String(row.value ?? '');
  return {
    key: row.key,
    value,
    preview: valuePreview(value),
    sizeBytes: utf8Bytes(value),
    ttlSeconds: remainingTtlSeconds(row.expires_at),
    expiresAt: row.expires_at || null,
    updatedAt: row.updated_at || '',
  };
}

async function dropExpired(
  supabase: ReturnType<typeof createServerClient>,
  namespaceId: string,
  key?: string,
) {
  const now = new Date().toISOString();
  let query = supabase.from('cloud_kv_entries').delete().eq('namespace_id', namespaceId).lte('expires_at', now);
  if (key) query = query.eq('key', key);
  await query;
}

async function namespaceStats(
  supabase: ReturnType<typeof createServerClient>,
  ids: string[],
) {
  const counts = new Map<string, { entryCount: number; sizeBytes: number }>();
  for (const id of ids) counts.set(id, { entryCount: 0, sizeBytes: 0 });
  if (ids.length === 0) return counts;

  const { data } = await supabase
    .from('cloud_kv_entries')
    .select('namespace_id, value, expires_at')
    .in('namespace_id', ids);

  for (const row of data || []) {
    if (isExpired(row.expires_at)) continue;
    const current = counts.get(row.namespace_id) || { entryCount: 0, sizeBytes: 0 };
    current.entryCount += 1;
    current.sizeBytes += utf8Bytes(String(row.value ?? ''));
    counts.set(row.namespace_id, current);
  }
  return counts;
}

function mapNamespace(
  row: { id: string; name: string; description?: string | null; created_at?: string | null },
  stats?: { entryCount: number; sizeBytes: number },
): KvNamespace {
  const sizeBytes = stats?.sizeBytes || 0;
  return {
    id: row.id,
    name: row.name,
    description: row.description || null,
    entryCount: stats?.entryCount || 0,
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes),
    createdAt: row.created_at || '',
  };
}

async function runIntent(
  userId: string,
  tenantId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options: GatewayOptions,
) {
  const actionIntent: ActionIntent = {
    intentId: options.intentId || crypto.randomUUID(),
    actor: { id: userId, type: 'user', tenantId, roles: ['tenant_developer'] },
    targetService: 'storage',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `kv_${verb}_${Date.now()}_${resourceUri}`.slice(0, 180),
    createdAt: new Date().toISOString(),
  };
  return processActionIntent(actionIntent, {
    ...options,
    tenantPolicyOverrides: [...(options.tenantPolicyOverrides || []), { tenantId, enforceTier: 1 as const }],
  });
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const namespaceId = searchParams.get('namespace') || searchParams.get('namespaceId');
    const key = searchParams.get('key');
    const prefixRaw = searchParams.get('prefix') || '';
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to read key-value data.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'kv');
    if (unpaid) return unpaid;
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

    if (namespaceId) {
      const { data: namespace, error: nsError } = await ownedNamespace(supabase, ownerIds, namespaceId);
      if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
      if (!namespace) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });

      if (key) {
        const safeKey = sanitizeKvKey(key);
        if (!safeKey) return err('BAD_REQUEST', 'Key is invalid.', { status: 400 });
        const { redisKvReady, redisKvGet } = await import('@/lib/kv/redisKv');
        if (await redisKvReady()) {
          const redisValue = await redisKvGet(namespace.id, safeKey);
          if (redisValue !== null) {
            return ok(mapEntry({ key: safeKey, value: redisValue, expires_at: null, updated_at: new Date().toISOString() }));
          }
        }
        const { data, error } = await supabase
          .from('cloud_kv_entries')
          .select('key, value, expires_at, updated_at')
          .eq('namespace_id', namespace.id)
          .eq('key', safeKey)
          .maybeSingle();
        if (error) return err('PERSIST_FAILED', 'The key could not be read.', { status: 503 });
        if (!data || isExpired(data.expires_at)) {
          if (data && (await callerMayOperateCloudOwner(supabase, user.id, String(namespace.user_id || user.id)))) {
            await dropExpired(supabase, namespace.id, safeKey);
          }
          return err('NOT_FOUND', `Key '${safeKey}' was not found.`, { status: 404 });
        }
        return ok(mapEntry(data));
      }

      const prefix = sanitizeKeyPrefix(prefixRaw);
      if (prefix === null) return err('BAD_REQUEST', 'Key prefix is invalid.', { status: 400 });

      if (await callerMayOperateCloudOwner(supabase, user.id, String(namespace.user_id || user.id))) {
        await dropExpired(supabase, namespace.id);
      }

      let query = supabase
        .from('cloud_kv_entries')
        .select('key, value, expires_at, updated_at')
        .eq('namespace_id', namespace.id);
      if (prefix) query = query.like('key', `${escapeLikePrefix(prefix)}%`);
      const { data, error } = await query.order('key', { ascending: true }).limit(MAX_LIST_KEYS + 1);
      if (error) return err('PERSIST_FAILED', 'Keys could not be read.', { status: 503 });

      const rows = data || [];
      const truncated = rows.length > MAX_LIST_KEYS;
      const entries = rows.slice(0, MAX_LIST_KEYS).filter((row) => !isExpired(row.expires_at)).map(mapEntry);
      const stats = await namespaceStats(supabase, [namespace.id]);
      return ok({
        namespace: mapNamespace(namespace, stats.get(namespace.id)),
        namespaceId: namespace.id,
        keys: entries.map((entry) => entry.key),
        entries,
        count: entries.length,
        truncated,
        limit: MAX_LIST_KEYS,
        backend: await backendCopy(),
      });
    }

    const { data: rows, error } = await supabase
      .from('cloud_kv_namespaces')
      .select('id, name, description, created_at')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false });
    if (error) return err('PERSIST_FAILED', 'Namespaces could not be read.', { status: 503 });

    const ids = (rows || []).map((row) => row.id);
    const stats = await namespaceStats(supabase, ids);
    const namespaces = (rows || []).map((row) => mapNamespace(row, stats.get(row.id)));
    const totalKeys = namespaces.reduce((sum, ns) => sum + ns.entryCount, 0);
    const totalBytes = namespaces.reduce((sum, ns) => sum + ns.sizeBytes, 0);

    return ok({
      namespaces,
      stats: {
        totalNamespaces: namespaces.length,
        totalKeys,
        totalBytes,
        totalSizeLabel: formatBytes(totalBytes),
      },
      backend: await backendCopy(),
      user: { id: user.id, email: user.email },
    });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
    const body = parsed as Record<string, unknown>;
    const { action = 'put', namespaceId, namespace, name, key, value, ttl, ttlSeconds, options = {}, intent } = body;
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to change key-value data.', { status: 401 });

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, String((intent as { actionVerb?: string } | undefined)?.actionVerb || action), {
      category: 'kv_store',
    });
    if (blocked) return blocked;
    if (intent) {
      return err('BAD_REQUEST', 'Submit KV actions on this endpoint. Actor identity is taken from the signed-in session.', { status: 400 });
    }

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    const gatewayOptions = (options || {}) as GatewayOptions;

    if (action === 'create_namespace') {
      const nsName = sanitizeNamespaceName(String(name || namespace || namespaceId || ''));
      if (!nsName) {
        return err('BAD_REQUEST', 'Namespace name must be 2–63 characters of letters, numbers, hyphen, or underscore.', { status: 400 });
      }
      const description = sanitizeNamespaceDescription(body.description);
      if (description === null) {
        return err('BAD_REQUEST', 'Description must be 240 characters or fewer.', { status: 400 });
      }

      const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id != null ? String(body.owner_id) : null);
      if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
      const ownerId = created.ownerId;

      const { data: existing } = await supabase
        .from('cloud_kv_namespaces')
        .select('id')
        .eq('user_id', ownerId)
        .eq('name', nsName)
        .maybeSingle();
      if (existing) return err('CONFLICT', 'That namespace name is already on this account.', { status: 409 });

      const gatewayResult = await runIntent(user.id, tenantId, 'create', `storage://kv/namespaces/${nsName}`, { name: nsName }, gatewayOptions);
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const { data: inserted, error: insertError } = await supabase
        .from('cloud_kv_namespaces')
        .insert({
          user_id: ownerId,
          name: nsName,
          description: description || null,
        })
        .select('id, name, description, created_at')
        .single();
      if (insertError || !inserted) {
        return err(insertError?.code === '23505' ? 'CONFLICT' : 'PERSIST_FAILED', persistMessage(insertError?.code), {
          status: insertError?.code === '23505' ? 409 : 503,
        });
      }
      return ok({
        status: 'executed',
        namespace: mapNamespace(inserted, { entryCount: 0, sizeBytes: 0 }),
        gateway: gatewayResult,
      });
    }

    if (action === 'update_namespace') {
      const nsKey = String(namespaceId || namespace || name || '');
      if (!nsKey) return err('BAD_REQUEST', 'Namespace ID is required.', { status: 400 });
      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: owned, error: nsError } = await ownedNamespace(supabase, ownerIds, nsKey);
      if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
      if (!owned) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(owned.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const nsOwnerId = String(owned.user_id || user.id);

      const description = sanitizeNamespaceDescription(body.description);
      if (description === null) {
        return err('BAD_REQUEST', 'Description must be 240 characters or fewer.', { status: 400 });
      }

      const gatewayResult = await runIntent(
        user.id,
        tenantId,
        'update',
        `storage://kv/namespaces/${owned.id}`,
        { namespaceId: owned.id },
        gatewayOptions,
      );
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const { data: updated, error: updateError } = await supabase
        .from('cloud_kv_namespaces')
        .update({ description: description || null })
        .eq('id', owned.id)
        .eq('user_id', nsOwnerId)
        .select('id, name, description, created_at')
        .single();
      if (updateError || !updated) return err('PERSIST_FAILED', 'The namespace was not saved.', { status: 503 });
      const stats = await namespaceStats(supabase, [updated.id]);
      return ok({
        status: 'executed',
        namespace: mapNamespace(updated, stats.get(updated.id)),
        gateway: gatewayResult,
      });
    }

    if (action === 'put' || action === 'set') {
      const nsKey = String(namespaceId || namespace || name || '');
      if (!nsKey) return err('BAD_REQUEST', 'namespaceId, key, and value are required.', { status: 400 });
      const safeKey = sanitizeKvKey(String(key || ''));
      if (!safeKey) return err('BAD_REQUEST', 'Key is required and must be 512 characters or fewer.', { status: 400 });
      const strVal = sanitizeKvValue(value);
      if (strVal === null) {
        return err('BAD_REQUEST', 'Value is required and must be 64 KB or smaller.', { status: 400 });
      }
      const parsedTtl = sanitizeTtlSeconds(ttlSeconds ?? ttl);
      if (parsedTtl === null) {
        return err('BAD_REQUEST', 'TTL must be a whole number of seconds up to one year, or left empty.', { status: 400 });
      }

      const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
      const { data: owned, error: nsError } = await ownedNamespace(supabase, ownerIds, nsKey);
      if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
      if (!owned) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });
      const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(owned.user_id || user.id));
      if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
      const nsOwnerId = String(owned.user_id || user.id);

      const expiresAt = expiresAtFromTtl(parsedTtl);
      const gatewayResult = await runIntent(
        user.id,
        tenantId,
        'insert',
        `storage://kv/namespaces/${owned.id}/entries/${safeKey}`,
        { namespaceId: owned.id, key: safeKey },
        gatewayOptions,
      );
      if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

      const { data: saved, error: upsertError } = await supabase
        .from('cloud_kv_entries')
        .upsert(
          {
            namespace_id: owned.id,
            user_id: nsOwnerId,
            key: safeKey,
            value: strVal,
            expires_at: expiresAt,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'namespace_id,key' },
        )
        .select('key, value, expires_at, updated_at')
        .single();
      if (upsertError || !saved) return err('PERSIST_FAILED', 'The key was not saved.', { status: 503 });
      try {
        const { redisKvReady, redisKvPut } = await import('@/lib/kv/redisKv');
        if (await redisKvReady()) await redisKvPut(owned.id, safeKey, strVal, parsedTtl);
      } catch {
        /* Postgres row remains the fallback store */
      }
      return ok({
        status: 'executed',
        key: safeKey,
        namespaceId: owned.id,
        entry: mapEntry(saved),
        gateway: gatewayResult,
      });
    }

    return err('BAD_REQUEST', `Unsupported action: ${String(action)}`, { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const namespaceId = String(searchParams.get('namespace') || searchParams.get('namespaceId') || body.namespaceId || body.namespace || '');
    const rawKey = searchParams.get('key') || body.key;
    const options = (body.options || {}) as GatewayOptions;
    if (!namespaceId) return err('BAD_REQUEST', 'Namespace ID is required.', { status: 400 });

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to delete key-value data.', { status: 401 });
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const { data: owned, error: nsError } = await ownedNamespace(supabase, ownerIds, namespaceId);
    if (nsError) return err('PERSIST_FAILED', 'The namespace could not be read.', { status: 503 });
    if (!owned) return ok({ status: 'executed', message: 'Namespace already deleted.' });
    const blockedOp = await refuseUnlessCloudOperator(supabase, user.id, String(owned.user_id || user.id));
    if (blockedOp) return err('FORBIDDEN', blockedOp, { status: 403 });
    const nsOwnerId = String(owned.user_id || user.id);

    const tenantId = (user.app_metadata?.tenant_id as string) || user.id;
    const safeKey = rawKey ? sanitizeKvKey(String(rawKey)) : null;
    if (rawKey && !safeKey) return err('BAD_REQUEST', 'Key is invalid.', { status: 400 });

    const gatewayResult = await runIntent(
      user.id,
      tenantId,
      'delete',
      safeKey ? `storage://kv/namespaces/${owned.id}/entries/${safeKey}` : `storage://kv/namespaces/${owned.id}`,
      { namespaceId: owned.id, key: safeKey },
      options,
    );
    if (gatewayResult.status !== 'executed') return ok(gatewayResult, { status: 202 });

    if (safeKey) {
      const { error } = await supabase.from('cloud_kv_entries').delete().eq('namespace_id', owned.id).eq('key', safeKey);
      if (error) return err('PERSIST_FAILED', 'The key was not deleted.', { status: 503 });
      try {
        const { redisKvDelete } = await import('@/lib/kv/redisKv');
        await redisKvDelete(owned.id, safeKey);
      } catch {
        /* Postgres delete already succeeded */
      }
      return ok({ status: 'executed', message: 'Key deleted.', gateway: gatewayResult });
    }

    const { error: entriesError } = await supabase.from('cloud_kv_entries').delete().eq('namespace_id', owned.id);
    if (entriesError) return err('PERSIST_FAILED', 'Namespace entries were not deleted.', { status: 503 });
    try {
      const { redisKvDeleteNamespace } = await import('@/lib/kv/redisKv');
      await redisKvDeleteNamespace(owned.id);
    } catch {
      /* Postgres delete already succeeded */
    }
    const { error } = await supabase.from('cloud_kv_namespaces').delete().eq('id', owned.id).eq('user_id', nsOwnerId);
    if (error) return err('PERSIST_FAILED', 'The namespace was not deleted.', { status: 503 });
    return ok({ status: 'executed', message: 'Namespace deleted.', gateway: gatewayResult });
  } catch {
    return err('INTERNAL_ERROR', 'The request could not be completed.', { status: 500 });
  }
}
