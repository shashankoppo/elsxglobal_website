/** Valkey/Redis value store for VaultKV. Namespace metadata stays in Postgres. */

import { redisCommand, redisConfigured, redisPing } from '@/lib/oss/redis';

function entryKey(namespaceId: string, key: string): string {
  return `vhkv:${namespaceId}:${key}`;
}

function indexKey(namespaceId: string): string {
  return `vhkv:${namespaceId}:__keys`;
}

export async function redisKvReady(): Promise<boolean> {
  return redisConfigured() && (await redisPing());
}

export async function redisKvGet(namespaceId: string, key: string): Promise<string | null> {
  const value = await redisCommand(['GET', entryKey(namespaceId, key)]);
  return typeof value === 'string' ? value : null;
}

export async function redisKvPut(namespaceId: string, key: string, value: string, ttlSeconds?: number | null): Promise<boolean> {
  const redisKey = entryKey(namespaceId, key);
  const stored =
    ttlSeconds && ttlSeconds > 0
      ? await redisCommand(['SET', redisKey, value, 'EX', String(ttlSeconds)])
      : await redisCommand(['SET', redisKey, value]);
  if (stored !== 'OK') return false;
  await redisCommand(['SADD', indexKey(namespaceId), key]);
  return true;
}

export async function redisKvDelete(namespaceId: string, key: string): Promise<void> {
  await redisCommand(['DEL', entryKey(namespaceId, key)]);
  await redisCommand(['SREM', indexKey(namespaceId), key]);
}

export async function redisKvDeleteNamespace(namespaceId: string): Promise<void> {
  const members = await redisCommand(['SMEMBERS', indexKey(namespaceId)]);
  if (Array.isArray(members)) {
    for (const member of members) {
      if (typeof member === 'string') await redisCommand(['DEL', entryKey(namespaceId, member)]);
    }
  }
  await redisCommand(['DEL', indexKey(namespaceId)]);
}
