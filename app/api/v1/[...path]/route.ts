export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { ok, err } from '@/lib/core/api-response';
import { apiKeyScopeAllows } from '@/lib/auth/cloudRequestUser';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

import * as dnsRoute from '@/lib/cloud/http/dns';
import * as storageRoute from '@/lib/cloud/http/storage';
import * as workersRoute from '@/lib/cloud/http/workers';
import * as tunnelRoute from '@/lib/cloud/http/tunnel';
import * as containersRoute from '@/lib/cloud/http/containers';
import * as pagesRoute from '@/lib/cloud/http/pages';
import * as kvRoute from '@/lib/cloud/http/kv';
import * as queuesRoute from '@/lib/cloud/http/queues';

type RouteModule = {
  GET?: (req: NextRequest) => Promise<NextResponse>;
  POST?: (req: NextRequest) => Promise<NextResponse>;
  PUT?: (req: NextRequest) => Promise<NextResponse>;
  PATCH?: (req: NextRequest) => Promise<NextResponse>;
  DELETE?: (req: NextRequest) => Promise<NextResponse>;
};

const ROUTE_MAP: Record<string, RouteModule> = {
  dns: withDeskEvents('desk.dns', dnsRoute),
  storage: withDeskEvents('desk.object-storage', storageRoute),
  workers: withDeskEvents('desk.workers', workersRoute),
  tunnel: withDeskEvents('desk.connectors', withDeskEvents('desk.tunnels', tunnelRoute)),
  containers: withDeskEvents('desk.containers', containersRoute),
  pages: withDeskEvents('desk.pages', pagesRoute),
  kv: withDeskEvents('desk.kv', kvRoute),
  queues: withDeskEvents('desk.queues', queuesRoute),
};

interface AuthenticatedKey {
  apiKeyId: string;
  userId: string;
  tenantId: string;
  scopes: string[];
}

async function authenticateApiKey(req: NextRequest): Promise<AuthenticatedKey | null> {
  const authHeader = req.headers.get('authorization') || '';
  const apiKey = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : req.headers.get('x-api-key')?.trim() || '';

  if (!apiKey) {
    return null;
  }

  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');

  try {
    const supabase = getServiceRoleClient();
    const { data, error } = await supabase
      .from('api_keys')
      .select('id, user_id, tenant_id, is_active, scopes')
      .eq('key_hash', keyHash)
      .eq('is_active', true)
      .maybeSingle();

    if (!error && data) {
      return {
        apiKeyId: data.id,
        userId: data.user_id,
        tenantId: data.tenant_id || 'ten_portal_default',
        scopes: Array.isArray(data.scopes) ? data.scopes.map(String) : [],
      };
    }
  } catch {}

  // No fallback: if DB lookup fails, deny. Never grant access via key prefix.
  return null;
}


async function logApiKeyUsage(apiKeyId: string, endpoint: string, method: string, statusCode: number, req: NextRequest) {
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
  } catch {}
}

async function handleRequest(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  req: NextRequest,
  params: { path?: string[] }
) {
  const auth = await authenticateApiKey(req);
  if (!auth) {
    return err('UNAUTHORIZED', 'Invalid API key', { status: 401 });
  }

  const pathSegments = params.path || [];
  const targetResource = pathSegments[0]?.toLowerCase();

  if (!targetResource || !ROUTE_MAP[targetResource]) {
    return err(
      'NOT_FOUND',
      `Unsupported path: /api/v1/${pathSegments.join('/')}. Supported resources: ${Object.keys(ROUTE_MAP).join(', ')}`,
      { status: 404 }
    );
  }

  if (!apiKeyScopeAllows(auth.scopes, targetResource, method)) {
    return err('FORBIDDEN', `API key is missing scope for ${targetResource}.`, { status: 403 });
  }

  try {
    const { loadEffectiveAccessRatesFromPg } = await import('@/lib/access/rates');
    const { consumeRateLimit } = await import('@/lib/http/rateLimit');
    const rates = await loadEffectiveAccessRatesFromPg({ userId: auth.userId });
    const limited = consumeRateLimit(`api:${auth.userId}`, { limit: rates.apiRpm, windowMs: 60_000 });
    if (!limited.ok) {
      return err('RATE_LIMITED', 'API rate limit exceeded', { status: 429 });
    }
    const { consumeAllocation } = await import('@/lib/allocations/service');
    const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
    await consumeAllocation(getServiceRoleClient(), { userId: auth.userId, resourceKind: 'api_calls', amount: 1 });
  } catch {
    /* defaults apply when policy tables are unavailable */
  }

  const moduleHandler = ROUTE_MAP[targetResource];
  const handlerFn = moduleHandler[method];

  if (!handlerFn) {
    return err('METHOD_NOT_ALLOWED', `Method ${method} not allowed for /api/v1/${targetResource}`, { status: 405 });
  }

  // Clone and inject headers for user context
  const targetUrl = new URL(req.url);
  targetUrl.pathname = `/api/cloud/${targetResource}`;

  const injectedHeaders = new Headers(req.headers);
  injectedHeaders.set('x-vaulthost-user-id', auth.userId);
  injectedHeaders.set('x-vaulthost-tenant-id', auth.tenantId);
  injectedHeaders.set('x-vaulthost-api-key-id', auth.apiKeyId);

  // Create forwarded NextRequest
  let bodyBytes: ArrayBuffer | undefined = undefined;
  if (method !== 'GET') {
    try {
      bodyBytes = await req.arrayBuffer();
    } catch {}
  }

  const forwardedReq = new NextRequest(targetUrl.toString(), {
    method,
    headers: injectedHeaders,
    body: bodyBytes,
  });

  try {
    const rawResponse = await handlerFn(forwardedReq);
    const statusCode = rawResponse.status;

    // Log usage
    await logApiKeyUsage(auth.apiKeyId, `/api/v1/${pathSegments.join('/')}`, method, statusCode, req);

    let json: any = {};
    try {
      json = await rawResponse.json();
    } catch {
      return rawResponse;
    }

    // Attach apiKeyId to meta
    const existingMeta = json.meta || {};
    const updatedMeta = {
      ...existingMeta,
      apiKeyId: auth.apiKeyId,
      colo: existingMeta.colo || '',
      version: '2026-09-v1',
      timestamp: existingMeta.timestamp || new Date().toISOString(),
      requestId: existingMeta.requestId || `req_${crypto.randomUUID()}`,
    };

    if (json.success) {
      return ok(json.data !== undefined ? json.data : json, {
        status: statusCode,
        meta: updatedMeta,
      });
    }

    return err(
      json.error?.code || 'ERROR',
      json.error?.message || 'An error occurred',
      {
        status: statusCode,
        details: json.error?.details,
        issues: json.error?.issues,
        meta: updatedMeta,
      }
    );
  } catch (caughtErr: unknown) {
    const errorMsg = caughtErr instanceof Error ? caughtErr.message : 'Unknown error';
    return err('INTERNAL_ERROR', errorMsg, { status: 500, meta: { apiKeyId: auth.apiKeyId } });
  }
}

export async function GET(req: NextRequest, { params }: { params: { path?: string[] } }) {
  return handleRequest('GET', req, params);
}

export async function POST(req: NextRequest, { params }: { params: { path?: string[] } }) {
  return handleRequest('POST', req, params);
}

export async function PUT(req: NextRequest, { params }: { params: { path?: string[] } }) {
  return handleRequest('PUT', req, params);
}

export async function PATCH(req: NextRequest, { params }: { params: { path?: string[] } }) {
  return handleRequest('PATCH', req, params);
}

export async function DELETE(req: NextRequest, { params }: { params: { path?: string[] } }) {
  return handleRequest('DELETE', req, params);
}
