/** Apply stored WAF policies to a public request on this deployment. */

import { customRulesFromMetadata, type WafCustomRule } from '@/lib/waf/customRules';
import { inspectWithPreferredEngine } from '@/lib/waf/coraza';
import { type WafDecision } from '@/lib/waf/inspect';
import { sql } from '@/lib/zerotrust/db';

type PolicyRow = { mode: string; target_domain: string | null; metadata?: unknown };

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function applies(policy: PolicyRow, host: string): boolean {
  const target = String(policy.target_domain || '').trim().toLowerCase();
  if (!target) return true;
  return host === target || host.endsWith(`.${target}`);
}

export async function inspectAccountRequest(input: {
  userId: string;
  url: string;
  userAgent?: string;
  body?: string;
}): Promise<WafDecision> {
  const rows = await sql<PolicyRow>(
    `SELECT mode, target_domain, metadata FROM public.edge_waf_policies
     WHERE user_id::text = $1 AND COALESCE(status, 'draft') NOT IN ('disabled', 'failed')`,
    [input.userId],
  );
  const host = hostOf(input.url);
  const matched = rows.filter((row) => applies(row, host));
  if (matched.length === 0) return { action: 'allow', rule: '' };
  const mode = matched.some((row) => row.mode === 'block') ? 'block' : 'detect';
  const customRules: WafCustomRule[] = [];
  for (const row of matched) {
    for (const rule of customRulesFromMetadata(row.metadata)) {
      if (!customRules.some((item) => item.id === rule.id)) customRules.push(rule);
    }
  }
  return inspectWithPreferredEngine({
    url: input.url,
    userAgent: input.userAgent,
    body: input.body,
    mode,
    customRules,
  });
}
