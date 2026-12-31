/** Apply stored Gateway desk policies to public /c/ and /w/ requests. */

import { sql } from '@/lib/zerotrust/db';

type CatalogRow = {
  status: string | null;
  metadata: Record<string, unknown> | null;
};

function asMeta(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  return {};
}

function hostFromTarget(raw: string): string {
  try {
    const url = raw.includes('://') ? new URL(raw) : new URL(`http://${raw}`);
    return url.hostname.toLowerCase();
  } catch {
    return raw.split('/')[0]?.split(':')[0]?.toLowerCase() || '';
  }
}

export function gatewayPolicyMatches(mode: string, match: string, target: string): boolean {
  const needle = match.trim().toLowerCase();
  const hay = target.trim().toLowerCase();
  if (!needle || !hay) return false;
  if (mode === 'dns' || mode === 'network') {
    const host = hostFromTarget(target);
    const matchHost = hostFromTarget(match);
    if (!host || !matchHost) return hay.includes(needle);
    return host === matchHost || host.endsWith(`.${matchHost}`) || host.includes(matchHost);
  }
  return hay.includes(needle);
}

export async function inspectGatewayRequest(input: {
  userId: string;
  url: string;
  host?: string;
}): Promise<{ action: 'allow' | 'block'; rule: string }> {
  const rows = await sql<CatalogRow>(
    `SELECT status, metadata FROM public.cloud_catalog_resources
     WHERE user_id::text = $1 AND kind = 'gateway'`,
    [input.userId],
  ).catch(() => []);
  let host = String(input.host || '')
    .split(':')[0]
    .trim()
    .toLowerCase();
  if (!host) {
    try {
      host = new URL(input.url).hostname.toLowerCase();
    } catch {
      host = '';
    }
  }
  for (const row of rows) {
    if (String(row.status || '') === 'disabled') continue;
    const meta = asMeta(row.metadata);
    const mode = String(meta.policyMode || 'dns').toLowerCase();
    const match = String(meta.match || '');
    const actionNote = String(meta.actionNote || 'record').toLowerCase();
    if (actionNote !== 'block') continue;
    const target = mode === 'http' ? input.url : host || input.url;
    if (gatewayPolicyMatches(mode, match, target)) {
      return { action: 'block', rule: `gateway:${match}` };
    }
  }
  return { action: 'allow', rule: '' };
}
