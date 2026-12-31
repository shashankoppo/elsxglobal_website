import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { sanitizeWorkerName } from '@/lib/workers/inventory';
import { invokeWorkerRequest, readInvokeBody } from '@/lib/workers/invoke';
import { inspectAccountRequest } from '@/lib/waf/enforce';
import { inspectGatewayRequest } from '@/lib/gateway/enforce';
import { isTrustedCronInvoke, workerHttpTriggerEnabled } from '@/lib/workers/triggerRuntime';
import { sql } from '@/lib/zerotrust/db';
import { parseWorkerEnv, workerEnvValues } from '@/lib/workers/vars';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request, rawName: string) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`worker-http:${ip}`, { limit: 120, windowMs: 60_000 });
  if (!limited.ok) return Response.json({ error: 'Too many requests. Retry shortly.' }, { status: 429 });
  const name = sanitizeWorkerName(rawName);
  if (!name) return Response.json({ error: 'Worker not found.' }, { status: 404 });
  try {
    let rows: Array<{ id: string; tenant_id: string; script_code: string | null; status: string | null; env_vars?: unknown }> = [];
    try {
      rows = await sql(
        `SELECT id, tenant_id, script_code, status, env_vars FROM public.cloud_workers WHERE name = $1`,
        [name],
      );
    } catch {
      rows = await sql(
        `SELECT id, tenant_id, script_code, status FROM public.cloud_workers WHERE name = $1`,
        [name],
      );
    }
    if (rows.length === 0) return Response.json({ error: 'Worker not found.' }, { status: 404 });
    if (rows.length > 1) {
      return Response.json({ error: 'This worker name is not unique on this deployment.' }, { status: 409 });
    }
    const row = rows[0];
    if (String(row.status || '') === 'suspended') {
      return Response.json({ error: 'This worker is suspended.' }, { status: 423 });
    }
    const cronInvoke = isTrustedCronInvoke(request.headers);
    if (!cronInvoke && !(await workerHttpTriggerEnabled(row.id))) {
      return Response.json({ error: 'The HTTP trigger for this worker is disabled on this deployment.' }, { status: 423 });
    }
    const inbound = await readInvokeBody(request);
    const bodyText = inbound.method === 'GET' || inbound.method === 'HEAD' ? '' : await inbound.clone().text().catch(() => '');
    const decision = await inspectAccountRequest({
      userId: String(row.tenant_id),
      url: request.url,
      userAgent: request.headers.get('user-agent') || '',
      body: bodyText.slice(0, 8000),
    });
    if (decision.action === 'block') {
      return Response.json({ error: 'This request was blocked by the account WAF policy.', rule: decision.rule }, { status: 403 });
    }
    const gateway = await inspectGatewayRequest({
      userId: String(row.tenant_id),
      url: request.url,
      host: request.headers.get('host') || '',
    });
    if (gateway.action === 'block') {
      return Response.json({ error: 'This request was blocked by the account Gateway policy.', rule: gateway.rule }, { status: 403 });
    }
    const bindingRows = await sql<{ binding_type: string; binding_name: string; target_resource: string }>(
      `SELECT binding_type, binding_name, target_resource FROM public.cloud_worker_bindings WHERE worker_id = $1`,
      [row.id],
    ).catch(() => []);
    const env: Record<string, string | { type: string; resource: string }> = {
      ...workerEnvValues(parseWorkerEnv(row.env_vars)),
    };
    for (const binding of bindingRows) {
      if (!binding.binding_name) continue;
      env[String(binding.binding_name)] = {
        type: String(binding.binding_type || ''),
        resource: String(binding.target_resource || ''),
      };
    }
    const response = await invokeWorkerRequest(String(row.script_code || ''), inbound, name, env);
    const runtime = response.headers.get('x-vaulthost-worker-runtime') || 'in-process-vm';
    const invokeNote = decision.action === 'detect' ? `invoke detect:${decision.rule}` : 'invoke';
    await sql(
      `INSERT INTO public.cloud_worker_logs (worker_id, method, path, status_code, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [row.id, request.method, new URL(request.url).pathname, response.status, `${invokeNote} runtime:${runtime}`],
    ).catch(() => undefined);
    return response;
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'BODY_TOO_LARGE') return Response.json({ error: 'Request body is too large.' }, { status: 413 });
    if (code === 'WORKER_TIMEOUT') return Response.json({ error: 'The worker timed out.' }, { status: 504 });
    return Response.json({ error: 'The worker could not be reached.' }, { status: 503 });
  }
}

export async function GET(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function POST(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function PUT(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function PATCH(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function DELETE(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
export async function HEAD(request: Request, context: { params: { name: string } }) {
  return handle(request, context.params.name);
}
