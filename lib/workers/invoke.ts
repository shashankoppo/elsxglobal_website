/** Worker invoke for this deployment. Prefers a configured workerd adapter when it answers. Not an edge isolate fleet. */

import vm from 'node:vm';
import { invokeHonestyCopy, isLoopbackRuntimeUrl } from '@/lib/workers/inventory';
import { WorkerdClient } from '@/lib/workers/workerd';

const MAX_BODY = 1_000_000;
const TIMEOUT_MS = 5_000;

function blockedHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) return true;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(host)) return true;
  return false;
}

function safeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || blockedHost(url.hostname)) {
    return Promise.reject(new Error('Worker fetch is limited to public HTTP origins.'));
  }
  return fetch(url, init);
}

function transformScript(script: string): string {
  return script
    .replace(/export\s+default\s+/g, 'module.exports = ')
    .replace(/export\s+(async\s+)?function\s+/g, '$1function ');
}

export type InvokeRuntime = 'workerd-adapter' | 'in-process-vm';

function withInvokeHonesty(response: Response, runtime: InvokeRuntime, note: string): Response {
  const headers = new Headers(response.headers);
  headers.set('x-vaulthost-worker-runtime', runtime);
  headers.set('x-vaulthost-worker-fleet', 'false');
  headers.set('x-vaulthost-worker-note', invokeHonestyCopy(runtime, note));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export type WorkerEnvValue = string | { type: string; resource: string };
export type WorkerEnv = Record<string, WorkerEnvValue>;

function adapterEnv(env: WorkerEnv): Record<string, { type: string; resource: string }> {
  const out: Record<string, { type: string; resource: string }> = {};
  for (const [key, value] of Object.entries(env)) {
    out[key] = typeof value === 'string' ? { type: 'plain_text', resource: value } : value;
  }
  return out;
}

function scriptEnv(env: WorkerEnv): WorkerEnv {
  const out: WorkerEnv = {};
  for (const [key, value] of Object.entries(env)) {
    out[key] = typeof value === 'string' ? value : value.type === 'plain_text' ? value.resource : value;
  }
  return out;
}

export async function invokeWorkerRequest(
  script: string,
  request: Request,
  workerName: string,
  env: WorkerEnv = {},
): Promise<Response> {
  const client = new WorkerdClient();
  const adapter = await client.probeAdapter();
  const runtimeEnv = scriptEnv(env);
  const boundEnv = adapterEnv(env);

  if (!adapter) {
    console.info(
      `[workers] /w/${workerName}/ has no configured workerd adapter; running in-process vm. Default localhost:8787 is not treated as a fleet.`,
    );
    const fallback = await invokeWorkerScript(script, request, runtimeEnv);
    return withInvokeHonesty(
      fallback,
      'in-process-vm',
      'No workerd adapter is configured. This /w request ran in-process on this deployment. The default localhost workerd address is not a fleet.',
    );
  }

  if (!adapter.reachable) {
    console.warn(
      `[workers] configured workerd adapter did not answer for /w/${workerName}/; falling back to in-process vm. workerd did not run.`,
    );
    const fallback = await invokeWorkerScript(script, request, runtimeEnv);
    return withInvokeHonesty(
      fallback,
      'in-process-vm',
      'The configured workerd adapter did not answer. This /w request ran in-process on this deployment. workerd did not run.',
    );
  }

  try {
    const dispatched = await client.invokeOnAdapter(adapter.url, workerName, script, request, boundEnv);
    if (dispatched) {
      const loopbackNote = adapter.loopback || isLoopbackRuntimeUrl(adapter.url)
        ? ' This is a loopback adapter, not a fleet.'
        : '';
      console.info(`[workers] /w/${workerName}/ dispatched through the configured workerd adapter.${loopbackNote}`);
      return withInvokeHonesty(
        dispatched,
        'workerd-adapter',
        `This /w request was dispatched to the configured workerd adapter. That adapter is not a worldwide isolate fleet.${loopbackNote}`,
      );
    }
    console.warn(
      `[workers] workerd adapter answered health for /w/${workerName}/ but did not execute the request; falling back to in-process vm.`,
    );
    const fallback = await invokeWorkerScript(script, request, runtimeEnv);
    return withInvokeHonesty(
      fallback,
      'in-process-vm',
      'The configured workerd adapter answered but did not execute this request. This /w request ran in-process on this deployment.',
    );
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'WORKERD_INVOKE_TIMEOUT') {
      console.warn(`[workers] workerd invoke timed out for /w/${workerName}/. Not falling back, because the adapter may have started the request.`);
      throw new Error('WORKER_TIMEOUT');
    }
    console.warn(
      `[workers] workerd invoke failed for /w/${workerName}/; falling back to in-process vm. workerd did not complete the request.`,
    );
    const fallback = await invokeWorkerScript(script, request, runtimeEnv);
    return withInvokeHonesty(
      fallback,
      'in-process-vm',
      'The configured workerd adapter did not complete this request. This /w request ran in-process on this deployment. workerd did not run.',
    );
  }
}

export async function invokeWorkerScript(script: string, request: Request, env: WorkerEnv = {}): Promise<Response> {
  const moduleRef: { exports: { fetch?: (req: Request, env?: WorkerEnv) => unknown } | ((req: Request, env?: WorkerEnv) => unknown) } = { exports: {} };
  const sandbox = {
    module: moduleRef,
    exports: moduleRef.exports,
    Request,
    Response,
    Headers,
    URL,
    fetch: safeFetch,
    env,
    console: { log() {}, error() {}, warn() {} },
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(transformScript(script), vm.createContext(sandbox), { timeout: 2_000 });
  const exported = moduleRef.exports;
  const handler = typeof exported === 'function' ? exported : exported?.fetch;
  if (typeof handler !== 'function') {
    return Response.json({ error: 'This worker script does not export fetch.' }, { status: 500 });
  }
  const result = await Promise.race([
    Promise.resolve(handler(request, env)),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('WORKER_TIMEOUT')), TIMEOUT_MS)),
  ]);
  if (result instanceof Response) return result;
  if (result == null) return new Response('', { status: 204 });
  return new Response(String(result), { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export async function readInvokeBody(request: Request): Promise<Request> {
  if (request.method === 'GET' || request.method === 'HEAD') return request;
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > MAX_BODY) throw new Error('BODY_TOO_LARGE');
  return new Request(request.url, { method: request.method, headers: request.headers, body });
}
