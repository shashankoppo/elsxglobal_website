/**
 * Resolve a cloud-route caller from a verified session or a hashed API key.
 * API keys are looked up with the service-role client and bound to the key owner.
 */

import type { NextRequest } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { authenticateAgentApiKey } from '@/lib/ai/agents/api-auth';

export type CloudAuthMode = 'session' | 'api_key';

export type CloudRequestUser = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  authMode?: CloudAuthMode;
  apiKeyId?: string;
  apiKeyScopes?: string[];
};

export async function getCloudRequestUser(req?: NextRequest | Request | null): Promise<CloudRequestUser | null> {
  try {
    const supabase = createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return { ...user, authMode: 'session' };
  } catch {
    /* fall through to API key */
  }

  if (!req) return null;
  const keyAuth = await authenticateAgentApiKey(req as NextRequest);
  if (!keyAuth) return null;
  return {
    id: keyAuth.userId,
    email: null,
    app_metadata: { tenant_id: keyAuth.tenantId },
    authMode: 'api_key',
    apiKeyId: keyAuth.apiKeyId,
    apiKeyScopes: keyAuth.scopes,
  };
}

export function apiKeyScopeAllows(
  scopes: string[] | null | undefined,
  resource: string,
  method: string
): boolean {
  const list = (scopes || []).map((s) => String(s).toLowerCase());
  if (list.includes('*') || list.includes(`${resource}:*`)) return true;
  const write = method !== 'GET' && method !== 'HEAD';
  if (write) return list.includes(`${resource}:write`) || list.includes('write');
  return (
    list.includes(`${resource}:read`) ||
    list.includes(`${resource}:write`) ||
    list.includes('read') ||
    list.includes('write')
  );
}
