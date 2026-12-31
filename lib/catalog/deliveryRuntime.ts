/** Apply cache-rule and speed desk records on this deployment. Not a PoP fleet. */

import { gzipSync } from 'zlib';
import { sql } from '@/lib/zerotrust/db';
import { purgeCdnCache } from '@/lib/cdn/originProxy';
import { pickCacheRule, type CacheRuleResolution, type CacheRuleRow } from '@/lib/catalog/cacheRules';

export {
  cacheRuleHostApplies,
  cacheRulePathMatches,
  cacheRuleSkips,
  pickCacheRule,
  sanitizeCacheRuleMatch,
  sanitizeCacheRulePriority,
  sanitizeCacheRuleTtl,
} from '@/lib/catalog/cacheRules';
export type { CacheRuleResolution, CacheRuleRow } from '@/lib/catalog/cacheRules';

type CatalogRow = CacheRuleRow;

function asMeta(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  return {};
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function pathOf(url: string, fallback: string): string {
  try {
    return new URL(url).pathname || fallback;
  } catch {
    return fallback;
  }
}

export function collectSpeedHosts(url: string, extraHosts: string[] = []): string[] {
  const hosts = new Set<string>();
  const primary = hostOf(url);
  if (primary) hosts.add(primary);
  for (const extra of extraHosts) {
    const host = String(extra || '')
      .trim()
      .toLowerCase()
      .replace(/\.$/, '');
    if (host) hosts.add(host);
  }
  return Array.from(hosts);
}

export function speedHostApplies(ruleHost: string, hosts: string[]): boolean {
  const target = ruleHost.trim().toLowerCase();
  if (!target) return true;
  return hosts.some((requestHost) => requestHost === target || requestHost.endsWith(`.${target}`));
}

export async function resolveCacheRule(input: {
  userId: string;
  url: string;
  path: string;
  fallbackTtl: number;
}): Promise<CacheRuleResolution> {
  const rows = await sql<CatalogRow>(
    `SELECT id, name, status, metadata, updated_at FROM public.cloud_catalog_resources
     WHERE user_id::text = $1 AND kind = 'cache-rules'`,
    [input.userId],
  ).catch(() => []);
  const host = hostOf(input.url);
  const path = input.path || pathOf(input.url, '/');
  return pickCacheRule(rows, { host, path, fallbackTtl: input.fallbackTtl });
}

export async function loadSpeedFlags(input: {
  userId: string;
  url: string;
  extraHosts?: string[];
}): Promise<{
  minify: boolean;
  compression: boolean;
}> {
  const rows = await sql<CatalogRow>(
    `SELECT id, status, metadata FROM public.cloud_catalog_resources
     WHERE user_id::text = $1 AND kind = 'speed'`,
    [input.userId],
  ).catch(() => []);
  const hosts = collectSpeedHosts(input.url, input.extraHosts || []);
  let minify = false;
  let compression = false;
  for (const row of rows) {
    if (String(row.status || '') === 'disabled') continue;
    const meta = asMeta(row.metadata);
    if (!speedHostApplies(String(meta.hostname || ''), hosts)) continue;
    if (String(meta.minify || '').toLowerCase() === 'on') minify = true;
    if (String(meta.compression || '').toLowerCase() === 'on') compression = true;
  }
  return { minify, compression };
}

export function minifyBody(contentType: string, body: Buffer): Buffer {
  const type = contentType.toLowerCase();
  const text = body.toString('utf8');
  if (type.includes('text/html')) {
    return Buffer.from(text.replace(/>\s+</g, '><').replace(/[ \t]{2,}/g, ' ').trim(), 'utf8');
  }
  if (type.includes('text/css') || type.includes('javascript')) {
    return Buffer.from(
      text
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{2,}/g, '\n')
        .trim(),
      'utf8',
    );
  }
  return body;
}

export async function applySpeedToResponse(input: {
  userId: string;
  url: string;
  extraHosts?: string[];
  request: Request;
  response: Response;
}): Promise<Response> {
  const flags = await loadSpeedFlags({
    userId: input.userId,
    url: input.url,
    extraHosts: input.extraHosts,
  });
  if (!flags.minify && !flags.compression) return input.response;
  if (input.request.method === 'HEAD') return input.response;
  const contentType = input.response.headers.get('content-type') || '';
  const canMinify =
    flags.minify && /text\/html|text\/css|javascript/i.test(contentType);
  if (!canMinify && !flags.compression) return input.response;
  const raw = Buffer.from(await input.response.arrayBuffer());
  let body = canMinify ? minifyBody(contentType, raw) : raw;
  const headers = new Headers(input.response.headers);
  headers.delete('content-length');
  if (canMinify) headers.set('X-Vault-Minify', 'on');
  const accept = (input.request.headers.get('accept-encoding') || '').toLowerCase();
  if (flags.compression && accept.includes('gzip') && body.length > 0) {
    body = gzipSync(body);
    headers.set('Content-Encoding', 'gzip');
    headers.set('X-Vault-Compression', 'gzip');
    const vary = headers.get('Vary');
    if (!vary) headers.set('Vary', 'Accept-Encoding');
    else if (!/\baccept-encoding\b/i.test(vary)) headers.set('Vary', `${vary}, Accept-Encoding`);
  }
  return new Response(new Uint8Array(body), { status: input.response.status, headers });
}

export async function purgeCacheRulesForUser(userId: string): Promise<number> {
  const rows = await sql<{ id: string }>(
    `SELECT id FROM public.edge_cdn_policies WHERE user_id::text = $1`,
    [userId],
  ).catch(() => []);
  for (const row of rows) purgeCdnCache(String(row.id));
  return rows.length;
}
