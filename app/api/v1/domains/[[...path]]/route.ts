import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { err, ok } from '@/lib/core/api-response';
import { DOMAIN_API_BASE, matchDomainEndpoint } from '@/lib/domains/apiCatalog';
import { authenticateDomainKey, logDomainApiCall, sql } from '@/lib/domains/consoleStore';
import { loadAccountPolicy, loadPricingConfig } from '@/lib/domains/pricingStore';
import { handleDomainApi, type ApiOutcome } from '@/lib/domains/publicApi';
import { clientIpFromHeaders, consumeRateLimit } from '@/lib/http/rateLimit';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const GRANTS: Record<string, string[]> = {
  read: ['domains:read', 'domains:write', 'domains:*'],
  write: ['domains:write', 'domains:*'],
  transfer: ['domains:transfer', 'domains:*'],
};

async function handle(req: NextRequest, { params }: { params: { path?: string[] } }) {
  const started = Date.now();
  const ip = clientIpFromHeaders(req.headers);
  const header = req.headers.get('authorization') || '';
  const raw = header.startsWith('Bearer ') ? header.slice(7).trim() : req.headers.get('x-api-key')?.trim() || '';
  if (!raw) return err('UNAUTHORIZED', 'Provide a domain API key in the Authorization header.', { status: 401 });

  let key: Awaited<ReturnType<typeof authenticateDomainKey>>;
  try {
    key = await authenticateDomainKey(raw);
  } catch {
    return err('UNAVAILABLE', 'The domain API is unavailable right now.', { status: 503 });
  }
  if (!key) {
    if (!consumeRateLimit(`domain-api-bad:${ip}`, { limit: 20, windowMs: 60_000 }).ok) return err('RATE_LIMITED', 'Too many requests.', { status: 429 });
    return err('UNAUTHORIZED', 'Invalid or expired API key.', { status: 401 });
  }

  const segments = (params.path || []).map((s) => decodeURIComponent(s));
  const method = req.method.toUpperCase();
  const endpoint = matchDomainEndpoint(method, segments);
  const meta = { apiKeyId: key.id };
  const finish = async (out: ApiOutcome) => {
    await logDomainApiCall(key!, { endpoint: `${DOMAIN_API_BASE}${endpoint?.path ? `/${endpoint.path}` : ''}`, method, status: out.status, ip, ms: Date.now() - started });
    return out.code ? err(out.code, out.message || 'Request failed.', { status: out.status, meta }) : ok(out.data, { status: out.status, meta });
  };

  try {
    if (!consumeRateLimit(`domain-api:${key.userId}`, { limit: 120, windowMs: 60_000 }).ok) {
      return finish({ status: 429, code: 'RATE_LIMITED', message: 'API rate limit exceeded.' });
    }
    const [config, account] = await Promise.all([loadPricingConfig(), loadAccountPolicy(key.userId)]);
    if (!config.policy.apiEnabled) return finish({ status: 503, code: 'UNAVAILABLE', message: 'The domain API is temporarily disabled.' });
    if (account.apiBlocked) return finish({ status: 403, code: 'FORBIDDEN', message: 'Domain API access is disabled on this account.' });
    if (!endpoint) return finish({ status: 404, code: 'NOT_FOUND', message: `No domain API endpoint for ${method} ${DOMAIN_API_BASE}/${segments.join('/')}.` });
    if (!GRANTS[endpoint.scope].some((s) => key!.scopes.includes(s))) {
      return finish({ status: 403, code: 'FORBIDDEN', message: `This key needs the domains:${endpoint.scope} scope.` });
    }

    let body: Record<string, unknown> = {};
    let text = '';
    if (method !== 'GET') {
      text = await req.text();
      if (text.length > 100_000) return finish({ status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' });
      if (text) {
        try {
          const parsed = JSON.parse(text);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('shape');
          body = parsed;
        } catch {
          return finish({ status: 400, code: 'BAD_REQUEST', message: 'Send a JSON object body.' });
        }
      }
    }

    const idem = method !== 'GET' ? req.headers.get('idempotency-key')?.trim().slice(0, 120) : '';
    if (idem) {
      const hash = crypto.createHash('sha256').update(`${method} ${segments.join('/')} ${text}`).digest('hex');
      const claimed = await sql(
        `INSERT INTO public.domain_api_idempotency (user_id, idem_key, request_hash) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING idem_key`,
        [key.userId, idem, hash],
      );
      if (!claimed[0]) {
        const [prev] = await sql('SELECT request_hash, status, response FROM public.domain_api_idempotency WHERE user_id = $1 AND idem_key = $2', [key.userId, idem]);
        if (prev?.request_hash !== hash) return finish({ status: 422, code: 'IDEMPOTENCY_MISMATCH', message: 'This Idempotency-Key was used for a different request.' });
        if (!prev.status) return finish({ status: 409, code: 'IN_PROGRESS', message: 'A request with this Idempotency-Key is still running.' });
        return finish(prev.response as ApiOutcome);
      }
    }

    const release = () => (idem ? sql('DELETE FROM public.domain_api_idempotency WHERE user_id = $1 AND idem_key = $2', [key!.userId, idem]).catch(() => []) : null);
    let out: ApiOutcome;
    try {
      out = await handleDomainApi({ userId: key.userId, scopes: key.scopes, endpoint, segments, query: req.nextUrl.searchParams, body });
    } catch (error) {
      await release();
      throw error;
    }
    if (idem) {
      if (out.status >= 500) await release();
      else await sql('UPDATE public.domain_api_idempotency SET status = $3, response = $4 WHERE user_id = $1 AND idem_key = $2', [key.userId, idem, out.status, JSON.stringify(out)]);
    }
    return finish(out);
  } catch (error) {
    console.error('[domain-api]', error instanceof Error ? error.message : error);
    return finish({ status: 500, code: 'INTERNAL_ERROR', message: 'The domain API could not complete this request.' });
  }
}

const handlers = withDeskEvents('desk.domain-list', {
  GET: handle,
  POST: handle,
  PUT: handle,
  PATCH: handle,
  DELETE: handle,
});
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PUT = handlers.PUT;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
