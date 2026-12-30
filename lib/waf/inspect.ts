/** Request inspection for stored WAF policies on this deployment. */

const RULES: Array<[string, RegExp]> = [
  ['Path traversal', /(\.\.[/\\])|(%00)|(\/etc\/passwd)/i],
  ['SQL injection', /\bunion\s+(all\s+)?select\b|\b(or|and)\s+'?1'?\s*=\s*'?1\b|;\s*drop\s+table\b/i],
  ['Cross-site scripting', /<\s*script\b|javascript\s*:|\bon(error|load)\s*=/i],
  ['Sensitive file probe', /\/\.(env|git|aws|ssh|htpasswd)(\/|$)/i],
];

export type WafDecision = { action: 'allow' | 'detect' | 'block'; rule: string };

export function inspectRequest(input: { url: string; userAgent?: string; body?: string; mode: 'detect' | 'block' }): WafDecision {
  let text = `${input.url} ${input.userAgent || ''} ${input.body || ''}`.slice(0, 8000);
  try {
    text = decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    /* keep raw */
  }
  const hit = RULES.find(([, re]) => re.test(text));
  if (!hit) return { action: 'allow', rule: '' };
  return { action: input.mode === 'block' ? 'block' : 'detect', rule: hit[0] };
}
