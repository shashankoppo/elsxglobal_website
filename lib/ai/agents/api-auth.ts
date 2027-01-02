import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';

export type AgentApiAuth = {
  apiKeyId: string;
  userId: string;
  tenantId: string;
  scopes: string[];
};

/**
 * Authenticate Bearer / x-api-key against api_keys (same plane as /api/v1/*).
 * Uses service role for hash lookup; never grants on prefix alone.
 */
export async function authenticateAgentApiKey(req: NextRequest): Promise<AgentApiAuth | null> {
  const authHeader = req.headers.get('authorization') || '';
  const apiKey = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : req.headers.get('x-api-key')?.trim() || '';

  if (!apiKey || apiKey.length < 16) return null;

  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');

  try {
    const supabase = getServiceRoleClient();
    const { data, error } = await supabase
      .from('api_keys')
      .select('id, user_id, tenant_id, is_active, scopes')
      .eq('key_hash', keyHash)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data?.user_id) return null;
    return {
      apiKeyId: data.id as string,
      userId: data.user_id as string,
      tenantId: (data.tenant_id as string) || 'ten_portal_default',
      scopes: Array.isArray(data.scopes) ? data.scopes.map(String) : [],
    };
  } catch {
    return null;
  }
}

export async function logAgentApiUsage(
  apiKeyId: string,
  endpoint: string,
  method: string,
  statusCode: number,
  req: NextRequest
): Promise<void> {
  try {
    const supabase = getServiceRoleClient();
    await supabase.from('api_key_usage').insert({
      api_key_id: apiKeyId,
      endpoint,
      method,
      status_code: statusCode,
      ip_address: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
      created_at: new Date().toISOString(),
    });
  } catch {
    /* usage logging best-effort */
  }
}
