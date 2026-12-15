import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';
import { getSopDefinition, listSopDefinitions } from './registry';
import { syncRegistryToDb } from './sync';
import type { SopAudience, SopRecord, SopStatus } from './types';

async function ensureSeeded(admin: SupabaseClient): Promise<void> {
  const { count } = await admin.from('platform_sops').select('id', { count: 'exact', head: true });
  if (!count || count < 1) {
    await syncRegistryToDb(admin);
  }
}

export async function listSops(
  admin: SupabaseClient,
  opts?: {
    audience?: SopAudience | 'all';
    category?: string;
    status?: SopStatus | 'all';
    includeSteps?: boolean;
    preferDb?: boolean;
  }
): Promise<SopRecord[]> {
  try {
    await ensureSeeded(admin);
    let q = admin.from('platform_sops').select('*').order('sort_order', { ascending: true });
    if (opts?.audience && opts.audience !== 'all') q = q.eq('audience', opts.audience);
    if (opts?.category) q = q.eq('category', opts.category);
    if (opts?.status && opts.status !== 'all') q = q.eq('status', opts.status);
    else if (!opts?.status) q = q.eq('status', 'published');

    const { data, error } = await q.limit(100);
    if (error) throw error;
    const rows = (data || []) as SopRecord[];

    if (opts?.includeSteps && rows.length) {
      const ids = rows.map((r) => r.id);
      const { data: steps } = await admin
        .from('platform_sop_steps')
        .select('*')
        .in('sop_id', ids)
        .order('step_order', { ascending: true });
      const { data: formats } = await admin
        .from('platform_sop_formats')
        .select('*')
        .in('sop_id', ids);
      for (const row of rows) {
        row.steps = (steps || []).filter((s) => s.sop_id === row.id);
        row.formats = (formats || []).filter((f) => f.sop_id === row.id);
      }
    }
    return rows;
  } catch {
    // DB unavailable — fall back to in-memory registry (still modular / API-shaped)
    return listSopDefinitions({
      category: opts?.category,
      audience: opts?.audience === 'all' ? undefined : opts?.audience,
      status: opts?.status === 'all' ? undefined : opts?.status || 'published',
    }).map((s, i) => ({
      id: `registry-${s.slug}`,
      slug: s.slug,
      title: s.title,
      category: s.category,
      audience: s.audience,
      risk_tier: s.riskTier,
      status: s.status,
      summary: s.summary,
      kb_slug: s.kbSlug || null,
      connector_id: s.connectorId || null,
      target_service: s.targetService || null,
      version: 1,
      sort_order: s.sortOrder ?? 100 + i,
      source: 'registry',
      updated_at: new Date().toISOString(),
      steps: opts?.includeSteps
        ? s.steps.map((st) => ({
            step_order: st.order,
            title: st.title,
            body: st.body,
            action_hint: st.actionHint || null,
            is_human_gate: Boolean(st.isHumanGate),
          }))
        : undefined,
      formats: opts?.includeSteps
        ? (s.formats || []).map((f) => ({
            format_key: f.key,
            label: f.label,
            mime: f.mime,
            template_body: f.templateBody,
          }))
        : undefined,
    }));
  }
}

export async function getSop(
  admin: SupabaseClient,
  slug: string
): Promise<SopRecord | null> {
  const fromDb = await listSops(admin, { status: 'all', includeSteps: true });
  const hit = fromDb.find((s) => s.slug === slug);
  if (hit) return hit;
  const def = getSopDefinition(slug);
  if (!def) return null;
  return {
    id: `registry-${def.slug}`,
    slug: def.slug,
    title: def.title,
    category: def.category,
    audience: def.audience,
    risk_tier: def.riskTier,
    status: def.status,
    summary: def.summary,
    kb_slug: def.kbSlug || null,
    connector_id: def.connectorId || null,
    target_service: def.targetService || null,
    version: 1,
    sort_order: def.sortOrder ?? 100,
    source: 'registry',
    updated_at: new Date().toISOString(),
    steps: def.steps.map((st) => ({
      step_order: st.order,
      title: st.title,
      body: st.body,
      action_hint: st.actionHint || null,
      is_human_gate: Boolean(st.isHumanGate),
    })),
    formats: (def.formats || []).map((f) => ({
      format_key: f.key,
      label: f.label,
      mime: f.mime,
      template_body: f.templateBody,
    })),
  };
}

export async function upsertAdminSop(
  admin: SupabaseClient,
  input: {
    slug: string;
    title: string;
    category: string;
    audience: string;
    riskTier: number;
    status: string;
    summary: string;
    kbSlug?: string | null;
    steps: Array<{ order: number; title: string; body: string; actionHint?: string; isHumanGate?: boolean }>;
    actorId?: string;
  }
): Promise<SopRecord> {
  const slug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
  if (slug.length < 4) throw new DomainError('validation', 'slug too short');
  if (input.title.trim().length < 3) throw new DomainError('validation', 'title required');

  const { data, error } = await admin
    .from('platform_sops')
    .upsert(
      {
        slug,
        title: input.title.trim(),
        category: input.category,
        audience: input.audience,
        risk_tier: input.riskTier,
        status: input.status,
        summary: input.summary.trim(),
        kb_slug: input.kbSlug || null,
        source: 'admin',
        updated_by: input.actorId || null,
        updated_at: new Date().toISOString(),
        version: 1,
      },
      { onConflict: 'slug' }
    )
    .select('*')
    .single();

  if (error || !data) throw new DomainError('validation', 'Could not save SOP', 503);

  await admin.from('platform_sop_steps').delete().eq('sop_id', data.id);
  if (input.steps?.length) {
    await admin.from('platform_sop_steps').insert(
      input.steps.map((st) => ({
        sop_id: data.id,
        step_order: st.order,
        title: st.title,
        body: st.body,
        action_hint: st.actionHint || null,
        is_human_gate: Boolean(st.isHumanGate),
      }))
    );
  }

  return (await getSop(admin, slug)) as SopRecord;
}

export function renderFormatTemplate(
  sop: SopRecord,
  formatKey: string,
  vars: Record<string, string> = {}
): { mime: string; label: string; body: string } | null {
  const fmt = (sop.formats || []).find((f) => f.format_key === formatKey);
  if (!fmt) return null;
  let body = fmt.template_body;
  for (const [k, v] of Object.entries(vars)) {
    body = body.replaceAll(`{{${k}}}`, v);
  }
  return { mime: fmt.mime, label: fmt.label, body };
}
