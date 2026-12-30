/**
 * Public HTTP ingress for a named tunnel.
 * Browsers hit /t/<subdomain>/ on this deployment. Traffic is forwarded
 * through the in-process relay to the origin connector. This is not a
 * global anycast fleet and it is not Cloudflare Tunnel.
 */

import crypto from 'crypto';
import { CONTACT } from '@/lib/contact';
import { sanitizeProtocol, sanitizeTarget } from '@/lib/tunnel/inventory';
import {
  attachClient,
  detachClient,
  fromClient,
  originOnline,
  receive,
} from '@/lib/tunnel/relay';
import { readRoutes, type TunnelRoute } from '@/lib/tunnel/routes';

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
  return String(env.NEXT_PUBLIC_SITE_URL || CONTACT.website.main).replace(/\/+$/, '');
}

export function relayPublicUrl(subdomain: string, env?: Record<string, string | undefined>): string {
  return `${tunnelSiteOrigin(env)}/t/${encodeURIComponent(subdomain)}/`;
}

export function stripTunnelPrefix(pathname: string, subdomain: string): string {
  const prefix = `/t/${subdomain}`;
  if (pathname === prefix || pathname === `${prefix}/`) return '/';
  if (pathname.startsWith(`${prefix}/`)) return pathname.slice(prefix.length) || '/';
  return pathname.startsWith('/') ? pathname : `/${pathname}`;
}

export function pickPublishedRoute(pathname: string, routes: TunnelRoute[]): string {
  return pickPublishedOrigin(pathname, routes, '').name;
}

export function pickPublishedOrigin(
  pathname: string,
  routes: TunnelRoute[],
  fallbackHost: string,
): { name: string; host: string } {
  const ranked = routes
    .filter((route) => route.path && route.path !== '/')
    .sort((a, b) => String(b.path).length - String(a.path).length);
  for (const route of ranked) {
    const prefix = String(route.path);
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return { name: route.name, host: `${route.host}:${route.port}` };
    }
  }
  return { name: 'default', host: fallbackHost };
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
  for (const line of lines.slice(1)) {
    const idx = line.indexOf(':');
    if (idx < 1) continue;
    const key = line.slice(0, idx).trim();
    if (HOP.has(key.toLowerCase())) continue;
    headers.append(key, line.slice(idx + 1).trim());
  }
  let body = raw.subarray(split + 4);
  if ((headers.get('transfer-encoding') || '').toLowerCase().includes('chunked')) {
    body = decodeChunked(body);
    headers.delete('transfer-encoding');
  }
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
    const deadline = Date.now() + 20_000;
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

export async function proxyPublicTunnel(row: PublicTunnelRow, request: Request, subdomain: string): Promise<Response> {
  const protocol = sanitizeProtocol(row.protocol) || 'http';
  if (protocol === 'tcp' || protocol === 'udp') {
    return Response.json({ error: 'This tunnel publishes a TCP or UDP service. Open it with the client connector, not a browser.' }, { status: 400 });
  }
  if (row.paused) {
    return Response.json({ error: 'This tunnel is paused.' }, { status: 423 });
  }
  if (row.access_app_id) {
    return Response.json({ error: 'This tunnel requires Zero Trust sign-in. Use the access link from the tunnel desk.' }, { status: 403 });
  }
  if (!originOnline(row.id)) {
    return Response.json({ error: 'The tunnel connector is offline. Start the connector on the origin machine, then retry.' }, { status: 503 });
  }

  const url = new URL(request.url);
  const path = `${stripTunnelPrefix(url.pathname, subdomain)}${url.search}`;
  const extra = readRoutes(row.routes);
  const target = sanitizeTarget(row.target || (row.local_port ? `http://127.0.0.1:${row.local_port}` : ''));
  const fallbackHost = target ? `${target.localIp}:${target.localPort}` : '127.0.0.1';
  const published = pickPublishedOrigin(stripTunnelPrefix(url.pathname, subdomain), extra, fallbackHost);
  const route = published.name;
  const host = published.host;
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > 1_000_000) {
    return Response.json({ error: 'Request body is too large for this tunnel.' }, { status: 413 });
  }

  try {
    const raw = await exchangeHttpOverRelay(
      row.id,
      route,
      encodeHttpRequest({ method: request.method, path, headers: request.headers, body, host }),
      new Set(['default', ...extra.map((item) => item.name)]),
    );
    const decoded = decodeHttpResponse(raw);
    if (!decoded) {
      return Response.json({ error: 'The origin returned an unreadable response.' }, { status: 502 });
    }
    return new Response(new Uint8Array(decoded.body), { status: decoded.status, headers: decoded.headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'CONNECTOR_OFFLINE') {
      return Response.json({ error: 'The tunnel connector is offline. Start the connector on the origin machine, then retry.' }, { status: 503 });
    }
    if (code === 'BUSY') {
      return Response.json({ error: 'This tunnel is busy. Retry shortly.' }, { status: 429 });
    }
    return Response.json({ error: 'The tunnel did not return a response from the origin.' }, { status: 502 });
  }
}
