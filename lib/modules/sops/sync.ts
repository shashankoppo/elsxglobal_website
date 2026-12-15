/**
 * Sync SOP_REGISTRY → platform_sops (strangler SSOT → DB for admin manageability).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { SOP_REGISTRY } from './registry';

export async function syncRegistryToDb(admin: SupabaseClient): Promise<{ upserted: number }> {
  let upserted = 0;
  for (const sop of SOP_REGISTRY) {
    const { data: row, error } = await admin
      .from('platform_sops')
      .upsert(
        {
          slug: sop.slug,
          title: sop.title,
          category: sop.category,
          audience: sop.audience,
          risk_tier: sop.riskTier,
          status: sop.status,
          summary: sop.summary,
          kb_slug: sop.kbSlug || null,
          connector_id: sop.connectorId || null,
          target_service: sop.targetService || null,
          sort_order: sop.sortOrder ?? 100,
          source: 'registry',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'slug' }
      )
      .select('id')
      .single();

    if (error || !row?.id) continue;
    upserted += 1;

    await admin.from('platform_sop_steps').delete().eq('sop_id', row.id);
    if (sop.steps.length) {
      await admin.from('platform_sop_steps').insert(
        sop.steps.map((st) => ({
          sop_id: row.id,
          step_order: st.order,
          title: st.title,
          body: st.body,
          action_hint: st.actionHint || null,
          is_human_gate: Boolean(st.isHumanGate),
        }))
      );
    }

    await admin.from('platform_sop_formats').delete().eq('sop_id', row.id);
    if (sop.formats?.length) {
      await admin.from('platform_sop_formats').insert(
        sop.formats.map((f) => ({
          sop_id: row.id,
          format_key: f.key,
          label: f.label,
          mime: f.mime,
          template_body: f.templateBody,
        }))
      );
    }
  }
  return { upserted };
}
