export const dynamic = 'force-dynamic';

import type { SupabaseClient } from '@supabase/supabase-js';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { listCatalogResources } from '@/lib/catalog/runtime';
import { probeSpeedPath, sanitizeSpeedProbePath } from '@/lib/speed/probe';

function asRows(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? (value as Array<Record<string, unknown>>) : [];
}

function originFrom(request: Request): string {
  const url = new URL(request.url);
  return url.origin;
}

async function ownedCdnNames(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data } = await supabase
    .from('edge_cdn_policies')
    .select('name')
    .eq('user_id', userId)
    .limit(100);
  const names = new Set<string>();
  for (const row of asRows(data)) {
    const name = String(row.name || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-');
    if (name) names.add(name);
    const raw = String(row.name || '').trim().toLowerCase();
    if (raw) names.add(raw);
  }
  return names;
}

async function ownedPagesNames(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data } = await supabase.from('cloud_pages_projects').select('name').eq('user_id', userId).limit(100);
  const names = new Set<string>();
  for (const row of asRows(data)) {
    const name = String(row.name || '').trim().toLowerCase();
    if (name) names.add(name);
  }
  return names;
}

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const [catalog, policies, projects, events] = await Promise.all([
    listCatalogResources(auth.supabase, auth.userId, 'speed'),
    auth.supabase
      .from('edge_cdn_policies')
      .select('id, name, domain, origin_url, status')
      .eq('user_id', auth.userId)
      .order('updated_at', { ascending: false })
      .limit(100),
    auth.supabase
      .from('cloud_pages_projects')
      .select('id, name, domain, status')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(100),
    auth.supabase
      .from('cloud_catalog_events')
      .select('id, resource_id, action, outcome, detail, created_at')
      .eq('user_id', auth.userId)
      .eq('kind', 'speed')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (catalog.error) return err('UNAVAILABLE', 'Speed settings could not be loaded.', { status: 503 });
  if (policies.error) return err('UNAVAILABLE', 'CDN policies could not be loaded for Speed probes.', { status: 503 });
  if (projects.error) return err('UNAVAILABLE', 'Pages projects could not be loaded for Speed probes.', { status: 503 });

  return ok({
    resources: catalog.data || [],
    policies: policies.data || [],
    projects: projects.data || [],
    events: events.data || [],
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as { path?: string; id?: string } | null;
  if (!body || typeof body !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });

  const target = sanitizeSpeedProbePath(body.path);
  if (!target) {
    return err('BAD_REQUEST', 'Probe a relative /c/<policy>/ or /p/<project>/ path on this deployment.', { status: 400 });
  }

  const owned =
    target.surface === 'cdn'
      ? await ownedCdnNames(auth.supabase, auth.userId)
      : await ownedPagesNames(auth.supabase, auth.userId);
  const slug = target.name.toLowerCase().replace(/\s+/g, '-');
  if (!owned.has(target.name.toLowerCase()) && !owned.has(slug)) {
    return err('NOT_FOUND', 'That /c/ or /p/ resource is not on this account.', { status: 404 });
  }

  const probe = await probeSpeedPath({
    origin: originFrom(request),
    target,
    cookie: request.headers.get('cookie'),
  });

  const recordId = String(body.id || '').trim();
  if (recordId) {
    const { data: current } = await auth.supabase
      .from('cloud_catalog_resources')
      .select('id, metadata, revision')
      .eq('id', recordId)
      .eq('user_id', auth.userId)
      .eq('kind', 'speed')
      .maybeSingle();
    if (current) {
      const metadata = {
        ...((current.metadata && typeof current.metadata === 'object' ? current.metadata : {}) as Record<string, unknown>),
        lastProbeAt: probe.probedAt,
        lastProbePath: probe.path,
        lastProbeStatus: probe.error ? 'failed' : `HTTP ${probe.status}`,
        lastProbeMinify: probe.minifyHeader || 'absent',
        lastProbeCompression: probe.compressionHeader || probe.contentEncoding || 'absent',
        lastProbeBytes: String(probe.bodyBytes),
        lastProbeDetail: probe.error || `${probe.path} HTTP ${probe.status}`,
      };
      await auth.supabase
        .from('cloud_catalog_resources')
        .update({
          metadata,
          actor_id: auth.userId,
          updated_at: probe.probedAt,
        })
        .eq('id', current.id)
        .eq('user_id', auth.userId);
      await auth.supabase.from('cloud_catalog_events').insert({
        user_id: auth.userId,
        resource_id: current.id,
        kind: 'speed',
        action: 'probe',
        outcome: probe.error ? 'failed' : 'saved',
        detail: String(metadata.lastProbeDetail).slice(0, 300),
      });
    }
  }

  return ok({ probe });
}
