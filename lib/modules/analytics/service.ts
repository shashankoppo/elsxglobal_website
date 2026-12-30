/**
 * First-party VaultAnalytics — never Mixpanel.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';

export type AnalyticsSite = {
  id: string;
  user_id: string;
  org_id: string | null;
  reseller_id: string | null;
  name: string;
  domain: string | null;
  write_key_prefix: string;
  is_active: boolean;
  created_at: string;
};

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function mintWriteKey(): { raw: string; hash: string; prefix: string } {
  const raw = `va_${crypto.randomBytes(24).toString('hex')}`;
  return { raw, hash: hashKey(raw), prefix: raw.slice(0, 10) };
}

export async function createAnalyticsSite(
  admin: SupabaseClient,
  opts: { userId: string; name: string; domain?: string; orgId?: string; resellerId?: string }
): Promise<{ site: AnalyticsSite; writeKey: string }> {
  const name = opts.name.trim();
  if (!name) throw new DomainError('validation', 'Site name is required');
  const key = mintWriteKey();
  const { data, error } = await admin
    .from('analytics_sites')
    .insert({
      user_id: opts.userId,
      org_id: opts.orgId || null,
      reseller_id: opts.resellerId || null,
      name,
      domain: opts.domain?.trim() || null,
      write_key_hash: key.hash,
      write_key_prefix: key.prefix,
    })
    .select('id, user_id, org_id, reseller_id, name, domain, write_key_prefix, is_active, created_at')
    .single();
  if (error || !data) throw new DomainError('validation', 'Could not create analytics site', 503);
  return { site: data as AnalyticsSite, writeKey: key.raw };
}

export async function listAnalyticsSites(
  admin: SupabaseClient,
  opts: { userId?: string; userIds?: string[]; staff?: boolean }
): Promise<AnalyticsSite[]> {
  let q = admin
    .from('analytics_sites')
    .select('id, user_id, org_id, reseller_id, name, domain, write_key_prefix, is_active, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (!opts.staff && opts.userIds?.length) q = q.in('user_id', opts.userIds);
  else if (!opts.staff && opts.userId) q = q.eq('user_id', opts.userId);
  const { data } = await q;
  return (data || []) as AnalyticsSite[];
}

function analyticsOwnerAllowed(
  ownerId: string,
  opts: { userId?: string; userIds?: string[]; staff?: boolean }
): boolean {
  if (opts.staff) return true;
  if (opts.userIds?.includes(ownerId)) return true;
  return Boolean(opts.userId && ownerId === opts.userId);
}

export async function updateAnalyticsSite(
  admin: SupabaseClient,
  opts: { siteId: string; userId: string; userIds?: string[]; staff?: boolean; name?: string; domain?: string | null; isActive?: boolean }
): Promise<AnalyticsSite> {
  const { data: existing } = await admin
    .from('analytics_sites')
    .select('id, user_id, org_id, reseller_id, name, domain, write_key_prefix, is_active, created_at')
    .eq('id', opts.siteId)
    .maybeSingle();
  if (!existing) throw new DomainError('not_found', 'Analytics site not found', 404);
  if (!analyticsOwnerAllowed(String(existing.user_id || ''), opts)) {
    throw new DomainError('forbidden', 'Not your analytics site', 403);
  }
  const patch: Record<string, unknown> = {};
  if (opts.name != null) {
    const name = opts.name.trim();
    if (name.length < 2 || name.length > 80) throw new DomainError('validation', 'Site name must be 2–80 characters');
    patch.name = name;
  }
  if (opts.domain !== undefined) {
    const domain = String(opts.domain || '').trim();
    patch.domain = domain || null;
  }
  if (opts.isActive != null) patch.is_active = Boolean(opts.isActive);
  if (!Object.keys(patch).length) throw new DomainError('validation', 'No updatable fields provided');
  const { data, error } = await admin
    .from('analytics_sites')
    .update(patch)
    .eq('id', opts.siteId)
    .select('id, user_id, org_id, reseller_id, name, domain, write_key_prefix, is_active, created_at')
    .single();
  if (error || !data) throw new DomainError('validation', 'Could not update analytics site', 503);
  return data as AnalyticsSite;
}

export async function deleteAnalyticsSite(
  admin: SupabaseClient,
  opts: { siteId: string; userId: string; userIds?: string[]; staff?: boolean }
): Promise<void> {
  const { data: existing } = await admin
    .from('analytics_sites')
    .select('id, user_id')
    .eq('id', opts.siteId)
    .maybeSingle();
  if (!existing) throw new DomainError('not_found', 'Analytics site not found', 404);
  if (!analyticsOwnerAllowed(String(existing.user_id || ''), opts)) {
    throw new DomainError('forbidden', 'Not your analytics site', 403);
  }
  const { error } = await admin.from('analytics_sites').delete().eq('id', opts.siteId);
  if (error) throw new DomainError('validation', 'Could not delete analytics site', 503);
}

export async function resolveSiteByWriteKey(
  admin: SupabaseClient,
  writeKey: string
): Promise<{ id: string; is_active: boolean } | null> {
  if (!writeKey || writeKey.length < 16) return null;
  const hash = hashKey(writeKey.trim());
  const { data } = await admin
    .from('analytics_sites')
    .select('id, is_active')
    .eq('write_key_hash', hash)
    .maybeSingle();
  return data;
}

export async function ingestEvents(
  admin: SupabaseClient,
  siteId: string,
  events: Array<{
    event_name?: string;
    path?: string;
    referrer?: string;
    properties?: Record<string, unknown>;
    visitor_id?: string;
    session_id?: string;
    occurred_at?: string;
  }>
): Promise<number> {
  if (!events.length) return 0;
  if (events.length > 50) throw new DomainError('validation', 'Max 50 events per batch', 400);
  const rows = events.map((e) => ({
    site_id: siteId,
    event_name: String(e.event_name || 'pageview').slice(0, 120),
    path: e.path ? String(e.path).slice(0, 2000) : null,
    referrer: e.referrer ? String(e.referrer).slice(0, 2000) : null,
    properties: e.properties && typeof e.properties === 'object' ? e.properties : {},
    visitor_id: e.visitor_id ? String(e.visitor_id).slice(0, 128) : null,
    session_id: e.session_id ? String(e.session_id).slice(0, 128) : null,
    occurred_at: e.occurred_at && !Number.isNaN(Date.parse(e.occurred_at)) ? e.occurred_at : new Date().toISOString(),
  }));
  const { error } = await admin.from('analytics_events').insert(rows);
  if (error) throw new DomainError('validation', 'Event ingest failed', 503);
  try {
    const { forwardEventsToUmami } = await import('@/lib/analytics/umami');
    await forwardEventsToUmami(events);
  } catch {
    /* first-party store already accepted the batch */
  }
  return rows.length;
}

export function analyticsRetentionHours(
  tier?: string | null,
  features?: Record<string, boolean> | null
): number {
  if (tier === 'business') return 24 * 365;
  if (features?.retention === true || tier === 'pro') return 24 * 90;
  return 24 * 7;
}

export async function querySiteSummary(
  admin: SupabaseClient,
  siteId: string,
  opts?: { sinceHours?: number; funnelSteps?: string[]; retentionHours?: number }
): Promise<{
  siteId: string;
  sinceHours: number;
  retentionHours: number;
  eventCount: number;
  pageviews: number;
  uniqueVisitors: number;
  topPaths: Array<{ path: string; count: number }>;
  funnel?: { steps: Array<{ step: string; visitors: number }> };
}> {
  const retentionHours = Math.min(Math.max(opts?.retentionHours || 24 * 7, 1), 24 * 365);
  const sinceHours = Math.min(Math.max(opts?.sinceHours || 24, 1), retentionHours);
  const since = new Date(Date.now() - sinceHours * 3600_000).toISOString();
  const { data, error } = await admin
    .from('analytics_events')
    .select('event_name, path, visitor_id')
    .eq('site_id', siteId)
    .gte('occurred_at', since)
    .order('occurred_at', { ascending: false })
    .limit(5000);
  if (error) throw new DomainError('validation', 'Query failed', 503);
  const rows = data || [];
  const visitors = new Set(rows.map((r) => r.visitor_id).filter(Boolean));
  const pathCounts = new Map<string, number>();
  let pageviews = 0;
  for (const r of rows) {
    if (r.event_name === 'pageview') pageviews += 1;
    const p = r.path || '/';
    pathCounts.set(p, (pathCounts.get(p) || 0) + 1);
  }
  const topPaths = [...pathCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([path, count]) => ({ path, count }));
  const summary: {
    siteId: string;
    sinceHours: number;
    retentionHours: number;
    eventCount: number;
    pageviews: number;
    uniqueVisitors: number;
    topPaths: Array<{ path: string; count: number }>;
    funnel?: { steps: Array<{ step: string; visitors: number }> };
  } = {
    siteId,
    sinceHours,
    retentionHours,
    eventCount: rows.length,
    pageviews,
    uniqueVisitors: visitors.size,
    topPaths,
  };

  const steps = (opts?.funnelSteps || []).map((s) => s.trim()).filter(Boolean).slice(0, 6);
  if (steps.length >= 2) {
    const byVisitor = new Map<string, Set<string>>();
    for (const r of rows) {
      const vid = r.visitor_id ? String(r.visitor_id) : '';
      if (!vid) continue;
      const key = String(r.event_name || r.path || '');
      const pathKey = String(r.path || '');
      if (!byVisitor.has(vid)) byVisitor.set(vid, new Set());
      byVisitor.get(vid)!.add(key);
      if (pathKey) byVisitor.get(vid)!.add(pathKey);
    }
    const reached: Array<{ step: string; visitors: number }> = [];
    let remaining = [...byVisitor.entries()];
    for (const step of steps) {
      remaining = remaining.filter(([, seen]) => seen.has(step));
      reached.push({ step, visitors: remaining.length });
    }
    summary.funnel = { steps: reached };
  }

  return summary;
}
