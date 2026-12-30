/** In-process worker invoke for this deployment. Not an edge isolate fleet. */

import vm from 'node:vm';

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

export async function invokeWorkerScript(script: string, request: Request): Promise<Response> {
  const moduleRef: { exports: { fetch?: (req: Request) => unknown } | ((req: Request) => unknown) } = { exports: {} };
  const sandbox = {
    module: moduleRef,
    exports: moduleRef.exports,
    Request,
    Response,
    Headers,
    URL,
    fetch: safeFetch,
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
    Promise.resolve(handler(request)),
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
