/**
 * Bind a VaultHost deal room to an OSS dataroom (ConeShare-first).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { getOssAdapter } from '@/lib/opensource/adapters';
import type { OssIntegrationRow } from '@/lib/opensource/types';
import { logDealActivity } from '@/lib/deal-room/activity';

export async function getPrimaryOssIntegration(
  admin: SupabaseClient,
  provider: string = 'coneshare'
): Promise<OssIntegrationRow | null> {
  const { data } = await admin
    .from('oss_integrations')
    .select('*')
    .eq('provider', provider)
    .neq('status', 'disabled')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data) return data as OssIntegrationRow;

  // Env bootstrap (Coolify) when DB row missing
  const base =
    provider === 'coneshare'
      ? process.env.CONESHARE_BASE_URL
      : provider === 'nextcloud'
        ? process.env.NEXTCLOUD_BASE_URL
        : provider === 'minio'
          ? process.env.MINIO_ENDPOINT
          : null;
  if (!base) return null;
  return {
    id: 'env',
    provider: provider as OssIntegrationRow['provider'],
    name: `${provider}-env`,
    base_url: base,
    status: 'configured',
    auth_mode: 'api_key',
    api_key_cipher: process.env.CONESHARE_API_KEY || process.env.NEXTCLOUD_APP_PASSWORD || null,
    username: process.env.CONESHARE_USERNAME || process.env.NEXTCLOUD_USERNAME || null,
    password_cipher: process.env.CONESHARE_PASSWORD || null,
    extra: {},
  };
}

export async function bindDealRoomToOss(
  admin: SupabaseClient,
  input: {
    roomId: string;
    title: string;
    summary?: string;
    actorUserId: string;
    provider?: string;
    watermark?: boolean;
    ndaGate?: boolean;
    downloadAllowed?: boolean;
  }
) {
  const provider = input.provider || 'coneshare';
  const integration = await getPrimaryOssIntegration(admin, provider);
  if (!integration) {
    throw new Error(
      `${provider} not configured. Set CONESHARE_BASE_URL (+ API key) or save oss_integrations.`
    );
  }

  const adapter = getOssAdapter(integration);
  const dataroom = await adapter.createDataroom({
    title: input.title,
    summary: input.summary,
    watermark: input.watermark !== false,
    ndaGate: input.ndaGate !== false,
  });

  let shareUrl = dataroom.shareUrl;
  if (adapter.createShareLink && dataroom.externalId && !String(dataroom.externalId).startsWith('pending')) {
    try {
      const link = await adapter.createShareLink({
        dataroomId: dataroom.externalId,
        emailGate: true,
        downloadAllowed: Boolean(input.downloadAllowed),
      });
      shareUrl = link.shareUrl || shareUrl;
    } catch {
      /* optional */
    }
  }

  let integrationId = integration.id;
  if (integrationId === 'env') {
    const { data: upserted } = await admin
      .from('oss_integrations')
      .upsert(
        {
          provider,
          name: `${provider}-env`,
          base_url: integration.base_url,
          status: 'configured',
          auth_mode: integration.auth_mode,
          api_key_cipher: integration.api_key_cipher,
          username: integration.username,
          password_cipher: integration.password_cipher,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'provider,name' }
      )
      .select('id')
      .maybeSingle();
    integrationId = upserted?.id || integrationId;
  }

  if (integrationId === 'env') {
    throw new Error('Persist oss_integrations row before binding (migration may be pending)');
  }

  const { data: binding, error } = await admin
    .from('deal_room_oss_bindings')
    .upsert(
      {
        room_id: input.roomId,
        integration_id: integrationId,
        external_type: 'dataroom',
        external_id: dataroom.externalId,
        external_url: dataroom.externalUrl,
        share_url: shareUrl || null,
        watermark: input.watermark !== false,
        nda_gate: input.ndaGate !== false,
        download_allowed: Boolean(input.downloadAllowed),
        metadata: { provider, raw: dataroom.raw || {} },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'room_id,integration_id,external_type' }
    )
    .select('*')
    .single();

  if (error || !binding) throw new Error(error?.message || 'OSS bind failed');

  await admin
    .from('deal_rooms')
    .update({
      oss_provider: provider,
      oss_external_url: shareUrl || dataroom.externalUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.roomId);

  await logDealActivity(admin, {
    roomId: input.roomId,
    actorUserId: input.actorUserId,
    eventType: 'oss.bound',
    message: `Bound ${provider} dataroom`,
    metadata: { externalId: dataroom.externalId, shareUrl },
  });

  return binding;
}

export async function listRoomBindings(admin: SupabaseClient, roomId: string) {
  const { data } = await admin
    .from('deal_room_oss_bindings')
    .select('*')
    .eq('room_id', roomId);
  return data || [];
}
