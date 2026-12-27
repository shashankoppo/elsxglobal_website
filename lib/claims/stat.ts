import { getClaim } from './registry';

export type ClaimStat = {
  value: number;
  suffix?: string;
  prefix?: string;
  label: string;
  decimals?: number;
};

function parseClaimNumber(raw: string): { prefix?: string; value: number; suffix?: string; decimals?: number } {
  const text = String(raw || '').trim();
  const match = text.match(/^(~)?(\d+(?:\.\d+)?)(.*)$/);
  if (!match) return { value: 0 };
  const decimals = match[2].includes('.') ? match[2].split('.')[1].length : undefined;
  return {
    prefix: match[1] || undefined,
    value: Number(match[2]),
    suffix: match[3] || undefined,
    decimals,
  };
}

/** Numeric StatCard payload sourced only from the claims registry. */
export function claimStat(id: string, label?: string): ClaimStat {
  const claim = getClaim(id);
  if (!claim || claim.status === 'retired') {
    return { value: 0, label: label || 'Not published' };
  }
  const parsed = parseClaimNumber(String(claim.value));
  const statusLabel = claim.status === 'target' ? `${claim.label} target` : claim.label;
  return {
    value: parsed.value,
    prefix: parsed.prefix,
    suffix: parsed.suffix,
    decimals: parsed.decimals,
    label: label || statusLabel,
  };
}

export function publishedDivisionStats(): ClaimStat[] {
  return [
    claimStat('clients', 'Active clients'),
    claimStat('countries', 'Countries served'),
    claimStat('deployments', 'Infrastructure deployments'),
    claimStat('uptime_sla', 'Platform uptime SLA target'),
  ];
}
