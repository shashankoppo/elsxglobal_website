/**
 * Fresh FX snapshot for live charges.
 * Fetches a public INR-base feed and caches it for one hour.
 * Non-INR Stripe charges fail closed when a fresh rate cannot be obtained.
 */

import { CHARGE_FX_INR_PER_UNIT } from '@/lib/billing/fxConvert';

export type LiveFxSnapshot = {
  asOf: string;
  status: 'live' | 'cached';
  inrPerUnit: Record<string, number>;
  source: string;
};

const CACHE_MS = 60 * 60 * 1000;
let cache: { at: number; snap: LiveFxSnapshot } | null = null;

function invertInrBase(rates: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { INR: 1 };
  for (const [code, perInr] of Object.entries(rates)) {
    const n = Number(perInr);
    if (n > 0) out[code.toUpperCase()] = 1 / n;
  }
  return out;
}

export async function loadFreshFxSnapshot(): Promise<LiveFxSnapshot> {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_MS) {
    return { ...cache.snap, status: 'cached' };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/INR', {
      signal: ctrl.signal,
      cache: 'no-store',
    });
    const json = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    if (!res.ok || json.result !== 'success' || !json.rates) {
      throw new Error('FX feed unavailable');
    }
    const snap: LiveFxSnapshot = {
      asOf: json.time_last_update_utc || new Date().toISOString(),
      status: 'live',
      inrPerUnit: invertInrBase(json.rates),
      source: 'open.er-api.com',
    };
    cache = { at: now, snap };
    return snap;
  } finally {
    clearTimeout(timer);
  }
}

export async function inrPerUnitForCharge(currency: string): Promise<{
  rate: number;
  asOf: string;
  status: 'live' | 'cached' | 'identity';
}> {
  const code = String(currency || 'INR').trim().toUpperCase() || 'INR';
  if (code === 'INR') {
    return { rate: 1, asOf: new Date().toISOString(), status: 'identity' };
  }
  const snap = await loadFreshFxSnapshot();
  const rate = snap.inrPerUnit[code] || CHARGE_FX_INR_PER_UNIT[code];
  if (!rate || rate <= 0) {
    throw new Error(`No fresh FX rate for ${code}`);
  }
  if (!snap.inrPerUnit[code]) {
    throw new Error(`Fresh FX feed missing ${code}`);
  }
  return { rate, asOf: snap.asOf, status: snap.status };
}

export function __resetFxCacheForTests(): void {
  cache = null;
}
