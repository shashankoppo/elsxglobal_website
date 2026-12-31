import { consumeRateLimitAsync, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { sanitizePolicyName } from '@/lib/cdn/inventory';
import { proxyCdnOrigin } from '@/lib/cdn/originProxy';
import { inspectAccountRequest } from '@/lib/waf/enforce';
import { inspectGatewayRequest } from '@/lib/gateway/enforce';
import { applySpeedToResponse, resolveCacheRule } from '@/lib/catalog/deliveryRuntime';
import { sql } from '@/lib/zerotrust/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function policySlug(raw: string): string | null {
  return sanitizePolicyName(decodeURIComponent(raw || ''));
}

async function handle(request: Request, rawName: string, pathParts: string[] | undefined) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = await consumeRateLimitAsync(`cdn-http:${ip}`, { limit: 120, windowMs: 60_000 });
  if (!limited.ok) return Response.json({ error: 'Too many requests. Retry shortly.' }, { status: 429 });
  const name = policySlug(rawName);
  if (!name) return Response.json({ error: 'CDN policy not found.' }, { status: 404 });
  try {
    const policies = await sql<{
      id: string;
      user_id: string;
      origin_url: string | null;
      cache_ttl_seconds: number | null;
      status: string | null;
      domain: string | null;
    }>(
      `SELECT id, user_id, origin_url, cache_ttl_seconds, status, domain
       FROM public.edge_cdn_policies
       WHERE name = $1 OR lower(replace(name, ' ', '-')) = lower($1)`,
      [name],
    );
    if (policies.length === 0) return Response.json({ error: 'CDN policy not found.' }, { status: 404 });
    if (policies.length > 1) {
      return Response.json({ error: 'This CDN policy name is not unique on this deployment.' }, { status: 409 });
    }
    const policy = policies[0];
    if (String(policy.status || '') === 'disabled') {
      return Response.json({ error: 'This CDN policy is disabled.' }, { status: 423 });
    }
    if (!policy.origin_url) {
      return Response.json({ error: 'This policy has no origin URL yet.' }, { status: 409 });
    }
    const decision = await inspectAccountRequest({
      userId: String(policy.user_id),
      url: request.url,
      userAgent: request.headers.get('user-agent') || '',
    });
    if (decision.action === 'block') {
      return Response.json({ error: 'This request was blocked by the account WAF policy.', rule: decision.rule }, { status: 403 });
    }
    const gateway = await inspectGatewayRequest({
      userId: String(policy.user_id),
      url: request.url,
      host: request.headers.get('host') || '',
    });
    if (gateway.action === 'block') {
      return Response.json({ error: 'This request was blocked by the account Gateway policy.', rule: gateway.rule }, { status: 403 });
    }
    const path = `/${(pathParts || []).join('/')}`;
    const resolvedPath = path === '/' ? '/' : path;
    const cacheRule = await resolveCacheRule({
      userId: String(policy.user_id),
      url: request.url,
      path: resolvedPath,
      fallbackTtl: Number(policy.cache_ttl_seconds) || 3600,
    });
    const proxied = await proxyCdnOrigin({
      policyId: policy.id,
      originUrl: policy.origin_url,
      ttlSeconds: cacheRule.ttlSeconds,
      skipCache: cacheRule.skipCache,
      request,
      path: resolvedPath,
    });
    const headers = new Headers(proxied.headers);
    headers.set('X-Vault-Cache-Rule', cacheRule.matched ? cacheRule.ruleName || 'matched' : 'policy-default');
    const annotated = new Response(proxied.body, { status: proxied.status, headers });
    return applySpeedToResponse({
      userId: String(policy.user_id),
      url: request.url,
      extraHosts: policy.domain ? [String(policy.domain)] : [],
      request,
      response: annotated,
    });
  } catch {
    return Response.json({ error: 'The CDN policy could not be reached.' }, { status: 503 });
  }
}

export async function GET(request: Request, context: { params: { name: string; path?: string[] } }) {
  return handle(request, context.params.name, context.params.path);
}
export async function HEAD(request: Request, context: { params: { name: string; path?: string[] } }) {
  return handle(request, context.params.name, context.params.path);
}
export async function POST(request: Request, context: { params: { name: string; path?: string[] } }) {
  return handle(request, context.params.name, context.params.path);
}
