/** Gateway desk copy, validation, and honest meters. */

import { asText } from '@/lib/catalog/names';
import {
  GATEWAY_ACTIONS,
  GATEWAY_MODES,
  isGatewayAction,
  isGatewayMode,
  type GatewayAction,
  type GatewayMode,
} from '@/lib/gateway/match';

export const GATEWAY_HONESTY =
  'DNS, HTTP, and network policies are stored on this account. Matching block policies reject public /c/ and /w/ requests on this deployment. Inspect runs a real DNS, HTTP, or TCP probe and records a hit only on a match. This is not a network firewall appliance, Tor gateway, or global edge fleet.';

export const GATEWAY_UNAVAILABLE = [
  'Matching block policies reject /c/ and /w/ on this deployment. A network firewall appliance is not attached.',
  'Network mode can TCP-probe a saved host:port only. This desk does not operate Tor.',
] as const;

export type GatewayPolicyFields = {
  policyMode: GatewayMode;
  match: string;
  actionNote: GatewayAction;
};

export function sanitizeGatewayMatch(raw: unknown): string | null {
  const value = asText(raw, 300);
  if (!value) return null;
  if (/[\u0000-\u001f]/.test(value)) return null;
  return value;
}

export function sanitizeGatewayPolicy(input: Record<string, unknown> | null | undefined):
  | { ok: true; fields: GatewayPolicyFields }
  | { ok: false; error: string } {
  const policyMode = asText(input?.policyMode, 20).toLowerCase() || 'dns';
  const actionNote = asText(input?.actionNote, 40).toLowerCase() || 'record';
  const match = sanitizeGatewayMatch(input?.match);
  if (!isGatewayMode(policyMode)) {
    return { ok: false, error: `Mode must be ${GATEWAY_MODES.join(', ')}.` };
  }
  if (!isGatewayAction(actionNote)) {
    return { ok: false, error: `Action must be ${GATEWAY_ACTIONS.join(', ')}.` };
  }
  if (!match) {
    return { ok: false, error: 'Match is required. Use a hostname, URL fragment, or host:port.' };
  }
  return { ok: true, fields: { policyMode, match, actionNote } };
}

export function sanitizeGatewaySetting(key: string, value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (key === 'policyMode') {
    const mode = asText(value, 20).toLowerCase();
    if (!isGatewayMode(mode)) return { ok: false, error: `Mode must be ${GATEWAY_MODES.join(', ')}.` };
    return { ok: true, value: mode };
  }
  if (key === 'actionNote') {
    const action = asText(value, 40).toLowerCase();
    if (!isGatewayAction(action)) return { ok: false, error: `Action must be ${GATEWAY_ACTIONS.join(', ')}.` };
    return { ok: true, value: action };
  }
  if (key === 'match') {
    const match = sanitizeGatewayMatch(value);
    if (!match) return { ok: false, error: 'Match is required. Use a hostname, URL fragment, or host:port.' };
    return { ok: true, value: match };
  }
  return { ok: true, value: asText(value, 4000) };
}

export function recordedHits(rows: Array<{ metadata?: Record<string, unknown> | null }>): number | null {
  let saw = false;
  let total = 0;
  for (const row of rows) {
    const raw = row.metadata?.hits;
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    saw = true;
    total += value;
  }
  return saw ? total : null;
}

export function inspectNotice(input: { matched: boolean; hits?: unknown; decision?: unknown }): string {
  if (!input.matched) return 'Inspect finished. The target did not match this policy. Hits were not incremented.';
  const hits = input.hits == null || input.hits === '' ? 'recorded' : String(input.hits);
  const decision = String(input.decision || 'record');
  return `Inspect matched. Hits now ${hits}. Decision ${decision}. Matching block policies reject /c/ and /w/ on this deployment.`;
}
