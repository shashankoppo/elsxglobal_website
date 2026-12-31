/** Coraza / OWASP CRS inspect adapter. Falls back to the in-process regex inspector. */

import { envUrl, probeHttp } from '@/lib/oss/probe';
import { matchCustomRules, type WafCustomRule } from '@/lib/waf/customRules';
import { inspectRequest, type WafDecision } from '@/lib/waf/inspect';

export function corazaUrl(): string {
  return envUrl('CORAZA_URL') || envUrl('WAF_INSPECT_URL');
}

export async function corazaReady(): Promise<boolean> {
  const base = corazaUrl();
  if (!base) return false;
  return (await probeHttp(`${base}/health`)) || (await probeHttp(base));
}

function customDecision(
  input: { url: string; userAgent?: string; body?: string; mode: 'detect' | 'block'; customRules?: WafCustomRule[] },
  current: WafDecision,
): WafDecision {
  if (current.action !== 'allow') return current;
  const custom = matchCustomRules(
    { url: input.url, userAgent: input.userAgent, body: input.body },
    input.customRules,
  );
  if (!custom) return current;
  return { action: input.mode === 'block' ? 'block' : 'detect', rule: custom.name };
}

export async function inspectWithPreferredEngine(input: {
  url: string;
  userAgent?: string;
  body?: string;
  mode: 'detect' | 'block';
  customRules?: WafCustomRule[];
}): Promise<WafDecision> {
  const base = corazaUrl();
  if (base && (await corazaReady())) {
    try {
      const res = await fetch(`${base}/inspect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: input.url,
          userAgent: input.userAgent || '',
          body: input.body || '',
          mode: input.mode,
        }),
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => null)) as { action?: string; rule?: string; blocked?: boolean } | null;
        const blocked = json?.blocked === true || json?.action === 'block' || json?.action === 'detect';
        if (!blocked) return customDecision(input, { action: 'allow', rule: '' });
        return {
          action: input.mode === 'block' ? 'block' : 'detect',
          rule: String(json?.rule || 'coraza'),
        };
      }
    } catch {
      /* fall through to in-process inspector */
    }
  }
  return inspectRequest(input);
}
