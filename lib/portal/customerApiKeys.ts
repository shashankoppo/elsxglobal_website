/**
 * Customer API keys — store SHA-256 only. The raw secret is returned once at mint.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const CUSTOMER_API_KEY_SELECT = 'id, user_id, name, key_prefix, is_active, created_at, last_used_at';

export type CustomerApiKeyPublic = {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  is_active: boolean;
  created_at: string | null;
  last_used_at: string | null;
};

export function hashCustomerApiKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function mintCustomerApiKeyMaterial(): { raw: string; hash: string; prefix: string } {
  const raw = `vh_live_${crypto.randomBytes(24).toString('hex')}`;
  return { raw, hash: hashCustomerApiKey(raw), prefix: raw.slice(0, 16) };
}

export function publicCustomerApiKey(row: Record<string, unknown>): CustomerApiKeyPublic {
  return {
    id: String(row.id || ''),
    user_id: String(row.user_id || ''),
    name: String(row.name || 'API key'),
    key_prefix: String(row.key_prefix || ''),
    is_active: row.is_active !== false,
    created_at: row.created_at ? String(row.created_at) : null,
    last_used_at: row.last_used_at ? String(row.last_used_at) : null,
  };
}

export async function listCustomerApiKeys(
  supabase: SupabaseClient,
  userId: string,
  ownerIds?: string[]
): Promise<CustomerApiKeyPublic[]> {
  const ids = ownerIds?.length ? ownerIds : [userId];
  const { data, error } = await supabase
    .from('api_keys')
    .select(CUSTOMER_API_KEY_SELECT)
    .in('user_id', ids)
    .is('reseller_id', null)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error('Unable to list API keys');
  return (data || []).map((row) => publicCustomerApiKey(row as Record<string, unknown>));
}

export async function mintCustomerApiKey(
  supabase: SupabaseClient,
  userId: string,
  name: string
): Promise<{ key: CustomerApiKeyPublic; secret: string }> {
  const label = name.trim().slice(0, 80) || `Default key ${new Date().toISOString().slice(0, 10)}`;
  const material = mintCustomerApiKeyMaterial();
  const id = crypto.randomUUID();
  const { data, error } = await supabase
    .from('api_keys')
    .insert({
      id,
      user_id: userId,
      name: label,
      key_hash: material.hash,
      key_prefix: material.prefix,
      is_active: true,
      created_at: new Date().toISOString(),
    })
    .select(CUSTOMER_API_KEY_SELECT)
    .maybeSingle();
  if (error || !data) throw new Error('The API key was not saved');
  return { key: publicCustomerApiKey(data as Record<string, unknown>), secret: material.raw };
}

export async function revokeCustomerApiKey(
  supabase: SupabaseClient,
  userId: string,
  keyId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from('api_keys')
    .delete()
    .eq('id', keyId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw new Error('The API key was not revoked');
  return Boolean(data?.id);
}
