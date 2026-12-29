/**
 * Per-user domain portfolio analysis: health scoring, prioritized actions,
 * and renewal forecasting. Pure functions shared by the API and the portal.
 */

import { daysUntil } from '@/lib/domains/catalog';
import type { DomainLifecycle } from '@/lib/domains/lifecycle';

export type DomainPreferences = {
  nameservers: string[];
  privacy: boolean;
  lockOnRegister: boolean;
  autoRenew: boolean;
  defaultYears: number;
  reminderDays: number;
};

export const DEFAULT_DOMAIN_PREFERENCES: DomainPreferences = {
  nameservers: [],
  privacy: true,
  lockOnRegister: true,
  autoRenew: true,
  defaultYears: 1,
  reminderDays: 30,
};

export function isHostname(host: string): boolean {
  return /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host);
}

export function normalizePreferences(raw: Partial<DomainPreferences> | null | undefined): DomainPreferences {
  const r = raw || {};
  const d = DEFAULT_DOMAIN_PREFERENCES;
  const hosts = Array.isArray(r.nameservers)
    ? Array.from(new Set(r.nameservers.map((h) => String(h || '').trim().toLowerCase()).filter(isHostname))).slice(0, 13)
    : [];
  const int = (v: unknown, min: number, max: number, f: number) => {
    const n = Math.trunc(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : f;
  };
  return {
    nameservers: hosts.length >= 2 ? hosts : [],
    privacy: typeof r.privacy === 'boolean' ? r.privacy : d.privacy,
    lockOnRegister: typeof r.lockOnRegister === 'boolean' ? r.lockOnRegister : d.lockOnRegister,
    autoRenew: typeof r.autoRenew === 'boolean' ? r.autoRenew : d.autoRenew,
    defaultYears: int(r.defaultYears, 1, 10, d.defaultYears),
    reminderDays: int(r.reminderDays, 7, 120, d.reminderDays),
  };
}

export function normalizeTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return Array.from(new Set(list.map((t) => String(t || '').trim().toLowerCase().replace(/[^a-z0-9 _-]/g, '').slice(0, 24)).filter(Boolean))).slice(0, 8);
}

export type PortfolioDomain = {
  id: string;
  domain: string | null;
  lifecycle: DomainLifecycle;
  expires: string | null;
  locked: boolean | null;
  privacy: boolean | null;
  privacySupported: boolean;
  nameservers: string[];
  checkedAt: string | null;
  autoRenew: boolean | null;
  renewalPaise: number;
};

export type PortfolioAction = {
  id: string;
  serviceId: string;
  domain: string;
  severity: 'critical' | 'warning' | 'info';
  kind: 'renew' | 'lock' | 'privacy-on' | 'sync' | 'auto-renew-on' | 'support' | 'wait';
  title: string;
  detail: string;
  weight: number;
};

export type PortfolioReport = {
  score: number;
  grade: 'Excellent' | 'Good' | 'Needs work' | 'At risk';
  actions: PortfolioAction[];
  annualRenewalPaise: number;
  dueNext90Paise: number;
  forecast: Array<{ month: string; count: number; paise: number }>;
};

export function analyzePortfolio(domains: PortfolioDomain[], prefs: DomainPreferences = DEFAULT_DOMAIN_PREFERENCES, now = Date.now()): PortfolioReport {
  const actions: PortfolioAction[] = [];
  let earned = 0;
  const buckets = new Map<string, { month: string; count: number; paise: number }>();
  const start = new Date(now);
  for (let i = 0; i < 12; i += 1) {
    const at = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const month = at.toISOString().slice(0, 7);
    buckets.set(month, { month, count: 0, paise: 0 });
  }
  let annual = 0;
  let due90 = 0;

  for (const d of domains) {
    const name = d.domain || 'Unnamed domain';
    const add = (severity: PortfolioAction['severity'], kind: PortfolioAction['kind'], title: string, detail: string, weight: number) =>
      actions.push({ id: `${d.id}:${kind}`, serviceId: d.id, domain: name, severity, kind, title, detail, weight });
    const days = daysUntil(d.expires, now);
    annual += d.renewalPaise;
    if (days != null && days <= 90) due90 += d.renewalPaise;
    if (d.expires && days != null) {
      const key = days < 0 ? start.toISOString().slice(0, 7) : new Date(d.expires).toISOString().slice(0, 7);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.count += 1;
        bucket.paise += d.renewalPaise;
      }
    }

    if (d.lifecycle === 'pending_registration' || d.lifecycle === 'transfer_pending') {
      earned += 60;
      add('info', 'wait', 'Setup in progress', 'This domain is being processed. You can manage it once it is active.', 10);
      continue;
    }
    if (d.lifecycle === 'unconfirmed') {
      earned += 50;
      add('warning', 'sync', 'Confirm domain status', 'Sync with the registrar to load expiry and security details.', 50);
      continue;
    }

    let points = 100;
    if (d.lifecycle === 'renew_failed') {
      points -= 50;
      add('critical', 'support', 'Renewal did not complete', 'Your payment was received but the registrar renewal failed. Contact support.', 100);
    } else if (days != null && days < 0) {
      points -= 60;
      add('critical', 'renew', 'Domain has expired', `Expired ${-days} days ago. Renew now to try to keep it.`, 95);
    } else if (days != null && days <= prefs.reminderDays) {
      points -= days <= 7 ? 40 : 25;
      add(days <= 7 ? 'critical' : 'warning', 'renew', `Renew within ${days} days`, 'Renew before expiry to keep your website and email online.', 90 - days / 10);
    }
    if (d.locked === false) {
      points -= 20;
      add('warning', 'lock', 'Turn on transfer lock', 'An unlocked domain can be transferred away.', 60);
    }
    if (d.privacySupported && prefs.privacy && d.privacy === false) {
      points -= 10;
      add('info', 'privacy-on', 'Enable WHOIS privacy', 'Hide your contact details from public lookups.', 30);
    }
    if (d.autoRenew === false && prefs.autoRenew) {
      points -= 10;
      add('info', 'auto-renew-on', 'Enable renewal billing', 'Renewal invoices are off for this domain.', 25);
    }
    if (d.nameservers.length < 2) {
      points -= 10;
      add('warning', 'sync', 'Check nameservers', 'Fewer than two nameservers are recorded.', 40);
    } else if (d.checkedAt && (daysUntil(d.checkedAt, now) ?? 0) < -30) {
      points -= 5;
      add('info', 'sync', 'Refresh domain details', 'Details were last synced over 30 days ago.', 15);
    }
    earned += Math.max(0, points);
  }

  const score = domains.length ? Math.round(earned / domains.length) : 100;
  return {
    score,
    grade: score >= 90 ? 'Excellent' : score >= 75 ? 'Good' : score >= 50 ? 'Needs work' : 'At risk',
    actions: actions.sort((a, b) => b.weight - a.weight),
    annualRenewalPaise: annual,
    dueNext90Paise: due90,
    forecast: Array.from(buckets.values()),
  };
}

export function remainingYears(expires: string | null | undefined, now = Date.now()): number {
  const days = daysUntil(expires, now);
  return days && days > 0 ? days / 365.25 : 0;
}
