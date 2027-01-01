/**
 * Public HTTP ingress for a named tunnel.
 * Browsers hit /t/<name>/ on this deployment, or a customer hostname
 * whose DNS points here. Traffic is forwarded through the in-process
 * relay to the origin connector. This is not a global anycast fleet.
 */

import crypto from 'crypto';
import { sanitizeProtocol, sanitizeTarget } from '@/lib/tunnel/inventory';
import {
  attachClient,
  detachClient,
  fromClient,
  originOnline,
  receive,
} from '@/lib/tunnel/relay';
import { isPublicRoute, readRoutes, type TunnelRoute } from '@/lib/tunnel/routes';
import { publishedTunnelOrigin, publishedTunnelUrl } from '@/lib/tunnel/publicOrigin';
import { bareHostname } from '@/lib/modules/reseller/hosts';

const HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

export type PublicTunnelRow = {
  id: string;
  name: string;
  subdomain?: string | null;
  protocol?: string | null;
  target?: string | null;
  local_port?: number | null;
  paused?: boolean | null;
  access_app_id?: string | null;
  routes?: unknown;
};

export function tunnelSiteOrigin(env: Record<string, string | undefined> = process.env): string {
  return publishedTunnelOrigin(env);
}

export function relayPublicUrl(nameOrSubdomain: string, env?: Record<string, string | undefined>): string {
  return publishedTunnelUrl(nameOrSubdomain, env);
}

export function stripTunnelPrefix(pathname: string, nameOrSubdomain: string): string {
  const key = decodeURIComponent(nameOrSubdomain);
  const prefix = `/t/${key}`;
  const encoded = `/t/${encodeURIComponent(key)}`;
  for (const candidate of [prefix, encoded]) {
    if (pathname === candidate || pathname === `${candidate}/`) return '/';
    if (pathname.startsWith(`${candidate}/`)) return pathname.slice(candidate.length) || '/';
  }
  return pathname.startsWith('/') ? pathname : `/${pathname}`;
}

function wantsHtml(request: Request): boolean {
  return (request.headers.get('accept') || '').includes('text/html');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function tunnelStatusResponse(
  request: Request,
  status: number,
  title: string,
  detail: string,
): Response {
  if (!wantsHtml(request)) {
    return Response.json({ error: detail }, { status });
  }
  const safeTitle = escapeHtml(title);
  const safeDetail = escapeHtml(detail);
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, sans-serif; background: #0b1220; color: #e8eefc; margin: 0; }
    main { max-width: 40rem; margin: 12vh auto; padding: 0 1.25rem; }
    h1 { font-size: 1.35rem; margin: 0 0 0.75rem; }
    p { line-height: 1.5; color: #b7c3dc; }
    a { color: #8cb4ff; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  </style>
</head>
<body>
  <main>
    <h1>${safeTitle}</h1>
    <p>${safeDetail}</p>
    <p>If you operate this tunnel, run the connector on the origin machine next to the local service, then reload. The origin service stays on <code>localhost</code> on that machine.</p>
  </main>
</body>
</html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

function pathMatches(pathname: string, path?: string): boolean {
  if (!path || path === '/') return true;
  return pathname === path || pathname.startsWith(`${path}/`);
}

function longestPathMatch(pathname: string, routes: TunnelRoute[]): TunnelRoute | null {
  const ranked = routes
    .filter((route) => route.path && route.path !== '/')
    .sort((a, b) => String(b.path).length - String(a.path).length);
  return ranked.find((route) => pathMatches(pathname, route.path)) || null;
}

export function pickPublishedRoute(pathname: string, routes: TunnelRoute[], hostname = ''): string {
  return pickPublishedOrigin(pathname, routes, '', hostname).name;
}

export function pickPublishedOrigin(
  pathname: string,
  routes: TunnelRoute[],
  fallbackHost: string,
  hostname = '',
): { name: string; host: string } {
  const host = hostname.trim().toLowerCase();
  const hostRoutes = host ? routes.filter((route) => route.hostname === host) : [];
  if (hostRoutes.length) {
    const matched = longestPathMatch(pathname, hostRoutes);
    if (matched) return { name: matched.name, host: `${matched.host}:${matched.port}` };
    const catchAll = hostRoutes.find((route) => !route.path || route.path === '/');
    if (catchAll) return { name: catchAll.name, host: `${catchAll.host}:${catchAll.port}` };
  }
  const pathOnly = routes.filter((route) => !route.hostname && isPublicRoute(route));
  const matched = longestPathMatch(pathname, pathOnly);
  if (matched) return { name: matched.name, host: `${matched.host}:${matched.port}` };
  return { name: 'default', host: fallbackHost };
}

export function requestPublicHostname(request: Request): string {
  return bareHostname(
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
      request.headers.get('host') ||
      '',
  );
}

export function stripIngressPrefix(pathname: string): string {
  if (pathname === '/tunnel-ingress' || pathname === '/tunnel-ingress/') return '/';
  if (pathname.startsWith('/tunnel-ingress/')) return pathname.slice('/tunnel-ingress'.length) || '/';
  return pathname.startsWith('/') ? pathname : `/${pathname}`;
}

export function encodeHttpRequest(input: {
  method: string;
  path: string;
  headers: Headers;
  body: Buffer;
  host: string;
}): Buffer {
  const lines = [`${input.method.toUpperCase()} ${input.path} HTTP/1.1`, `Host: ${input.host}`];
  input.headers.forEach((value, key) => {
    if (HOP.has(key.toLowerCase())) return;
    lines.push(`${key}: ${value}`);
  });
  lines.push('Connection: close');
  lines.push(`Content-Length: ${input.body.length}`);
  lines.push('', '');
  return Buffer.concat([Buffer.from(lines.join('\r\n'), 'utf8'), input.body]);
}

export function decodeHttpResponse(raw: Buffer): { status: number; headers: Headers; body: Buffer } | null {
  const split = raw.indexOf('\r\n\r\n');
  if (split < 0) return null;
  const head = raw.subarray(0, split).toString('utf8');
  const lines = head.split('\r\n');
  const status = Number((lines[0] || '').split(' ')[1] || 0);
  if (!Number.isInteger(status) || status < 100) return null;
  const headers = new Headers();
  let chunked = false;
  for (const line of lines.slice(1)) {
    const idx = line.indexOf(':');
    if (idx < 1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key.toLowerCase() === 'transfer-encoding' && value.toLowerCase().includes('chunked')) chunked = true;
    if (HOP.has(key.toLowerCase())) continue;
    headers.append(key, value);
  }
  let body = raw.subarray(split + 4);
  if (chunked) body = decodeChunked(body);
  return { status, headers, body };
}

function decodeChunked(input: Buffer): Buffer {
  const parts: Buffer[] = [];
  let offset = 0;
  while (offset < input.length) {
    const lineEnd = input.indexOf('\r\n', offset);
    if (lineEnd < 0) break;
    const size = Number.parseInt(input.subarray(offset, lineEnd).toString('utf8'), 16);
    if (!Number.isFinite(size) || size < 0) break;
    offset = lineEnd + 2;
    if (size === 0) break;
    parts.push(input.subarray(offset, offset + size));
    offset += size + 2;
  }
  return Buffer.concat(parts);
}

function responseComplete(raw: Buffer): boolean {
  const split = raw.indexOf('\r\n\r\n');
  if (split < 0) return false;
  const head = raw.subarray(0, split).toString('utf8').toLowerCase();
  const lengthMatch = head.match(/\r\ncontent-length:\s*(\d+)/);
  if (lengthMatch) return raw.length >= split + 4 + Number(lengthMatch[1]);
  if (head.includes('\r\ntransfer-encoding: chunked')) return raw.includes(Buffer.from('\r\n0\r\n\r\n'));
  return false;
}

export async function exchangeHttpOverRelay(tunnelId: string, route: string, requestBytes: Buffer, routes: Set<string>): Promise<Buffer> {
  if (!originOnline(tunnelId)) throw new Error('CONNECTOR_OFFLINE');
  const peer = crypto.randomBytes(12).toString('hex');
  const stream = crypto.randomBytes(12).toString('hex');
  if (!attachClient(tunnelId, peer)) throw new Error('BUSY');
  try {
    fromClient(tunnelId, peer, [{ t: 'open', s: stream, r: route }], routes);
    for (let offset = 0; offset < requestBytes.length; offset += 24_000) {
      fromClient(
        tunnelId,
        peer,
        [{ t: 'data', s: stream, d: requestBytes.subarray(offset, offset + 24_000).toString('base64') }],
        routes,
      );
    }
    const chunks: Buffer[] = [];
    const deadline = Date.now() + 60_000;
    let closed = false;
    while (Date.now() < deadline && !closed) {
      const frames = await receive(tunnelId, 'client', peer, 1500);
      if (!frames) break;
      for (const frame of frames) {
        if (frame.s !== stream) continue;
        if (frame.t === 'data' && frame.d) chunks.push(Buffer.from(frame.d, 'base64'));
        if (frame.t === 'close') closed = true;
      }
      const raw = Buffer.concat(chunks);
      if (responseComplete(raw) || (closed && raw.length)) return raw;
    }
    const raw = Buffer.concat(chunks);
    if (!raw.length) throw new Error('ORIGIN_TIMEOUT');
    return raw;
  } finally {
    fromClient(tunnelId, peer, [{ t: 'close', s: stream }], routes);
    detachClient(tunnelId, peer);
  }
}

export async function proxyPublicTunnel(
  row: PublicTunnelRow,
  request: Request,
  pathKey: string,
  options?: { hostIngress?: boolean },
): Promise<Response> {
  const protocol = sanitizeProtocol(row.protocol) || 'http';
  if (protocol === 'tcp' || protocol === 'udp') {
    return tunnelStatusResponse(request, 400, 'This tunnel is not a browser URL', 'This tunnel publishes a TCP or UDP service. Open it with the client connector.');
  }
  if (row.paused) {
    return tunnelStatusResponse(request, 423, 'This tunnel is paused', 'Resume the tunnel on the tunnels desk, then retry.');
  }
  if (row.access_app_id) {
    return tunnelStatusResponse(request, 403, 'Sign-in required', 'This tunnel requires Zero Trust sign-in. Use the access link from the tunnel desk.');
  }
  if (!originOnline(row.id)) {
    return tunnelStatusResponse(
      request,
      503,
      `${row.name} is waiting for its connector`,
      'Start the VaultHost connector on the origin machine next to the local service, then reload this URL.',
    );
  }

  const url = new URL(request.url);
  const pathname = options?.hostIngress ? stripIngressPrefix(url.pathname) : stripTunnelPrefix(url.pathname, pathKey);
  const path = `${pathname}${url.search}`;
  const extra = readRoutes(row.routes);
  const target = sanitizeTarget(row.target || (row.local_port ? `http://127.0.0.1:${row.local_port}` : ''));
  const fallbackHost = target ? `${target.localIp}:${target.localPort}` : '127.0.0.1:8080';
  const published = pickPublishedOrigin(pathname, extra, fallbackHost, requestPublicHostname(request));
  const route = published.name;
  const host = published.host;
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > 10_000_000) {
    return tunnelStatusResponse(request, 413, 'Request too large', 'Request body is too large for this tunnel.');
  }

  const headers = new Headers(request.headers);
  const publicHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (publicHost && !headers.has('x-forwarded-host')) headers.set('x-forwarded-host', publicHost);
  if (!headers.has('x-forwarded-proto')) {
    headers.set('x-forwarded-proto', url.protocol.replace(':', '') || 'https');
  }

  try {
    const raw = await exchangeHttpOverRelay(
      row.id,
      route,
      encodeHttpRequest({ method: request.method, path, headers, body, host }),
      new Set(['default', ...extra.map((item) => item.name)]),
    );
    const decoded = decodeHttpResponse(raw);
    if (!decoded) {
      return tunnelStatusResponse(request, 502, 'Unreadable origin response', 'The origin returned an unreadable response.');
    }
    return new Response(new Uint8Array(decoded.body), { status: decoded.status, headers: decoded.headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'CONNECTOR_OFFLINE') {
      return tunnelStatusResponse(request, 503, `${row.name} is waiting for its connector`, 'Start the VaultHost connector on the origin machine next to the local service, then reload this URL.');
    }
    if (code === 'BUSY') {
      return tunnelStatusResponse(request, 429, 'This tunnel is busy', 'Retry shortly.');
    }
    return tunnelStatusResponse(request, 502, 'The origin did not answer', 'The connector is online, but the local service did not return a response. Confirm the service is listening on the origin machine.');
  }
}
