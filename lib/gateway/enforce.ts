/** Apply stored Gateway desk policies to public /c/ and /w/ requests. */

import { sql } from '@/lib/zerotrust/db';
import { gatewayPolicyMatches } from '@/lib/gateway/match';

export { gatewayPolicyMatches } from '@/lib/gateway/match';

type CatalogRow = {
  id?: string;
  name?: string | null;
  status: string | null;
  metadata: Record<string, unknown> | null;
};

function asMeta(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  return {};
}

async function recordEnforcement(input: {
  userId: string;
  policyId: string;
  policyName: string;
  match: string;
  host: string;
  url: string;
}) {
  const detail = `Blocked ${input.host || input.url} by ${input.policyName || input.match}`.slice(0, 300);
  await sql(
    `INSERT INTO public.cloud_catalog_events (user_id, resource_id, kind, action, outcome, detail)
     VALUES ($1::uuid, $2::uuid, 'gateway', 'enforce', 'blocked', $3)`,
    [input.userId, input.policyId, detail],
  ).catch(() => undefined);
}

export async function inspectGatewayRequest(input: {
  userId: string;
  url: string;
  host?: string;
}): Promise<{ action: 'allow' | 'block'; rule: string }> {
  const rows = await sql<CatalogRow>(
    `SELECT id, name, status, metadata FROM public.cloud_catalog_resources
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
      const policyId = String(row.id || '');
      if (policyId) {
        await recordEnforcement({
          userId: input.userId,
          policyId,
          policyName: String(row.name || ''),
          match,
          host,
          url: input.url,
        });
      }
      return { action: 'block', rule: `gateway:${match}` };
    }
  }
  return { action: 'allow', rule: '' };
}
