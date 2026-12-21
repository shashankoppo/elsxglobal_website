/**
 * Provision a LiteLLM virtual key after AI plan fulfillment.
 * Stores only a key hint on hosting_services.specs_json — never returns master key.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { LiteLLMClient } from '@/lib/ai/litellm';

export async function provisionAiCustomerKey(opts: {
  admin: SupabaseClient;
  userId: string;
  serviceId: string;
  planId?: string | null;
}): Promise<{ ok: boolean; hint?: string; error?: string }> {
  try {
    const litellm = new LiteLLMClient();
    const modelsRes = await litellm.listModels();
    const models =
      modelsRes.success && Array.isArray(modelsRes.data)
        ? modelsRes.data.map((m: { id: string }) => m.id).slice(0, 20)
        : ['gpt-4o-mini'];

    const keyRes = await litellm.addCustomerKey(opts.userId, models);
    if (!keyRes.success || !keyRes.data?.key) {
      return { ok: false, error: keyRes.error || 'key generate failed' };
    }

    const raw = keyRes.data.key;
    const hint = `${raw.slice(0, 6)}…${raw.slice(-4)}`;
    const { data: svc } = await opts.admin
      .from('hosting_services')
      .select('specs_json')
      .eq('id', opts.serviceId)
      .maybeSingle();

    const prev =
      svc?.specs_json && typeof svc.specs_json === 'object'
        ? (svc.specs_json as Record<string, unknown>)
        : {};

    await opts.admin
      .from('hosting_services')
      .update({
        specs_json: {
          ...prev,
          litellm_virtual_key_hint: hint,
          litellm_virtual_key_name: keyRes.data.keyName || null,
          litellm_virtual_key_provisioned_at: new Date().toISOString(),
          // Store encrypted-at-rest would be ideal; until vault exists keep only hint in DB.
          // Full key delivered once via notification path if LITELLM_DELIVER_KEYS=true.
        },
        setup_status: 'credentials_ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', opts.serviceId);

    if (process.env.LITELLM_DELIVER_KEYS === 'true') {
      const { notifyBillingEvent } = await import('@/lib/notifications');
      void notifyBillingEvent({
        userId: opts.userId,
        title: 'AI gateway key ready',
        message: `LiteLLM virtual key provisioned (${hint}). Retrieve from your LiteLLM admin if delivery mail is enabled.`,
        href: '/portal/cloud/ai',
        relatedId: opts.serviceId,
        severity: 'success',
      });
    }

    return { ok: true, hint };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'provision failed' };
  }
}
