/** Pure Gateway match helpers. Safe to import from the desk UI. */

export const GATEWAY_MODES = ['dns', 'http', 'network'] as const;
export const GATEWAY_ACTIONS = ['record', 'allow', 'block'] as const;

export type GatewayMode = (typeof GATEWAY_MODES)[number];
export type GatewayAction = (typeof GATEWAY_ACTIONS)[number];

export function hostFromTarget(raw: string): string {
  try {
    const url = raw.includes('://') ? new URL(raw) : new URL(`http://${raw}`);
    return url.hostname.toLowerCase();
  } catch {
    return raw.split('/')[0]?.split(':')[0]?.toLowerCase() || '';
  }
}

export function isGatewayMode(value: string): value is GatewayMode {
  return (GATEWAY_MODES as readonly string[]).includes(value);
}

export function isGatewayAction(value: string): value is GatewayAction {
  return (GATEWAY_ACTIONS as readonly string[]).includes(value);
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

export function gatewayEnforcementHint(actionNote: string, status: string): string {
  if (status === 'disabled') return 'Disabled. /c/ and /w/ skip this policy.';
  if (String(actionNote || '').toLowerCase() === 'block') {
    return 'Enabled block. Matching /c/ and /w/ requests return 403 on this deployment.';
  }
  if (String(actionNote || '').toLowerCase() === 'allow') {
    return 'Enabled allow. This policy does not reject /c/ or /w/.';
  }
  return 'Enabled record. Inspect can store a hit. /c/ and /w/ are not rejected by this policy.';
}
