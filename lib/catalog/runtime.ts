import { createHash, randomBytes } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { asRecord, asText, sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { mergeMetadata, nextRevision } from '@/lib/sync/crdt';
import { emitDeskEvent } from '@/lib/bus/emit';

type Client = SupabaseClient;

const RESOURCE_SELECT = 'id, kind, name, status, environment, metadata, revision, created_at, updated_at';

export async function listCatalogResources(supabase: Client, userId: string, kind: string) {
  return supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('user_id', userId)
    .eq('kind', kind)
    .order('updated_at', { ascending: false })
    .limit(100);
}

export async function listAllCatalogResources(supabase: Client, userId: string) {
  return supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(500);
}

export async function createCatalogResource(
  supabase: Client,
  userId: string,
  input: { kind: string; name: string; environment?: string | null; metadata?: Record<string, unknown> }
) {
  const service = catalogServiceById(input.kind);
  if (!service?.inventoryKind) return { error: 'Unknown catalog desk.', status: 400 as const };
  const name = sanitizeCatalogName(input.name);
  if (!name) return { error: 'Name must be 2–63 characters of letters, numbers, or hyphens.', status: 400 as const };
  const metadata = { ...(input.metadata || {}) };
  if (input.kind === 'secrets' && typeof metadata.value === 'string') {
    metadata.hash = createHash('sha256').update(metadata.value).digest('hex');
    delete metadata.value;
  }
  if (input.kind === 'turnstile') {
    metadata.siteKey = `vh_${randomBytes(8).toString('hex')}`;
    metadata.secretHash = createHash('sha256').update(randomBytes(16)).digest('hex');
  }
  if (input.kind === 'ssl') {
    const { prepareSslCreateMetadata } = await import('@/lib/catalog/sslProbe');
    const prepared = prepareSslCreateMetadata(metadata);
    for (const key of Object.keys(metadata)) delete metadata[key];
    Object.assign(metadata, prepared);
  }
  const { data, error } = await supabase
    .from('cloud_catalog_resources')
    .insert({
      user_id: userId,
      kind: input.kind,
      name,
      status: 'recorded',
      environment: input.environment || null,
      metadata,
      revision: 1,
      actor_id: userId,
    })
    .select(RESOURCE_SELECT)
    .single();
  if (error) {
    return {
      error: error.code === '23505' ? 'That name is already on this desk.' : 'The record was not saved.',
      status: (error.code === '23505' ? 409 : 503) as 409 | 503,
    };
  }
  await writeEvent(supabase, userId, data.id, input.kind, 'create', 'saved');
  await emitDeskEvent({
    channel: channelForKind(input.kind),
    eventType: `${channelForKind(input.kind)}.create`,
    userId,
    recordId: data.id,
    payload: { kind: input.kind, name, revision: 1 },
  });
  return { resource: data };
}

export async function deleteCatalogResource(supabase: Client, userId: string, id: string) {
  const { data } = await supabase
    .from('cloud_catalog_resources')
    .select('id, kind, name')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  const { error } = await supabase.from('cloud_catalog_resources').delete().eq('id', id).eq('user_id', userId);
  if (error) return { error: 'The record was not deleted.', status: 503 as const };
  if (data) {
    await writeEvent(supabase, userId, id, String(data.kind), 'delete', 'saved');
    await emitDeskEvent({
      channel: channelForKind(String(data.kind)),
      eventType: `${channelForKind(String(data.kind))}.delete`,
      userId,
      recordId: id,
      payload: { kind: data.kind, name: data.name },
    });
  }
  return { deleted: true };
}

export async function executeCatalogAction(
  supabase: Client,
  userId: string,
  input: { kind: string; id?: string; action: string; payload?: Record<string, unknown> }
) {
  const action = asText(input.action, 40).toLowerCase();
  const payload = asRecord(input.payload);
  if (!input.id) return { error: 'Record id is required.', status: 400 as const };
  const { data: current, error } = await supabase
    .from('cloud_catalog_resources')
    .select(RESOURCE_SELECT)
    .eq('id', input.id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !current) return { error: 'That record is not on this desk.', status: 404 as const };

  const metadata = { ...asRecord(current.metadata) };
  let status = String(current.status || 'recorded');
  let detail = action;

  if (action === 'enable' || action === 'resume') status = 'recorded';
  else if (action === 'disable' || action === 'pause') status = 'disabled';
  else if (action === 'put_state' || action === 'bind' || action === 'settings' || action === 'rule') {
    const key = asText(payload.key || payload.stateKey || 'default', 80) || 'default';
    const hasExplicitValue =
      Object.prototype.hasOwnProperty.call(payload, 'value') || Object.prototype.hasOwnProperty.call(payload, 'stateValue');
    const value = asText(hasExplicitValue ? (payload.value ?? payload.stateValue) : JSON.stringify(payload), 4000);
    const sslRecord = String(current.kind) === 'ssl' || input.kind === 'ssl';
    if (sslRecord && action === 'settings') {
      if (['issuer', 'expiry', 'certIssuer', 'certNotAfter', 'certSubject', 'certFingerprint', 'certStatus', 'handshakeOk'].includes(key)) {
        return { error: 'Issuer and expiry are recorded from a TLS handshake, not from settings.', status: 400 as const };
      }
      if (key === 'hostname') {
        const host = sanitizeHostname(value);
        if (!host) return { error: 'A valid hostname is required.', status: 400 as const };
        const { pendingSslPatch } = await import('@/lib/catalog/sslProbe');
        const note = asText(metadata.note, 240);
        Object.assign(metadata, pendingSslPatch(host));
        if (note) metadata.note = note;
      } else if (key === 'note') {
        metadata.note = value.slice(0, 240);
      } else {
        return { error: 'SSL settings accept a hostname or a note. Probe the certificate to record issuer and expiry.', status: 400 as const };
      }
    }
    await supabase.from('cloud_catalog_state').upsert(
      {
        user_id: userId,
        resource_id: current.id,
        state_key: key,
        state_value: sslRecord && action === 'settings' && key === 'hostname' ? String(metadata.hostname || value) : sslRecord && action === 'settings' && key === 'note' ? String(metadata.note || '') : value,
        revision: nextRevision(Number(current.revision) || 1),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'resource_id,state_key' }
    );
    if (!(sslRecord && action === 'settings')) metadata[key] = value;
  } else if (action === 'health_check') {
    if (String(current.kind) === 'ssl' || input.kind === 'ssl') {
      const host = sanitizeHostname(metadata.hostname);
      if (!host) return { error: 'Attach a hostname before probing the certificate.', status: 400 as const };
      const { applySslProbe, probeSslHostname } = await import('@/lib/catalog/sslProbe');
      const probe = await probeSslHostname(host);
      applySslProbe(metadata, probe);
      detail = `${host}: ${probe.certDetail}`;
    } else {
      return {
        error: 'Health check is unavailable on this catalog record. Probe a saved origin on the networking desk when that runtime is attached.',
        status: 400 as const,
      };
    }
  } else if (action === 'purge') {
    if (String(current.kind) !== 'cache-rules' && input.kind !== 'cache-rules') {
      return {
        error: 'Purge is unavailable on this catalog desk. CDN origin cache purge lives on the CDN product API, not on catalog cache-rule records.',
        status: 400 as const,
      };
    }
    const { purgeCacheRulesForUser } = await import('@/lib/catalog/deliveryRuntime');
    const purged = await purgeCacheRulesForUser(userId);
    metadata.lastPurgeAt = new Date().toISOString();
    metadata.lastPurgePolicies = String(purged);
    detail = `Purged in-process origin cache for ${purged} CDN ${purged === 1 ? 'policy' : 'policies'}.`;
  } else if (action === 'deploy' || action === 'run' || action === 'trigger') {
    return {
      error: 'This product action is unavailable. No deploy, run, or trigger runtime is attached to this catalog record.',
      status: 400 as const,
    };
  } else if (action === 'query') {
    metadata.lastQueryAt = new Date().toISOString();
    metadata.lastQuery = asText(payload.query || payload.q || '', 500);
  } else if (action === 'attach_hostname') {
    const host = sanitizeHostname(payload.hostname);
    if (!host) return { error: 'A valid hostname is required.', status: 400 as const };
    if (String(current.kind) === 'ssl' || input.kind === 'ssl') {
      const { pendingSslPatch } = await import('@/lib/catalog/sslProbe');
      const note = asText(metadata.note, 240);
      Object.assign(metadata, pendingSslPatch(host));
      if (note) metadata.note = note;
    } else {
      metadata.hostname = host;
    }
  } else if (action === 'test_webhook') {
    if (String(current.kind) !== 'webhooks' && input.kind !== 'webhooks') {
      return { error: 'Webhook tests are only available on the webhooks desk.', status: 400 as const };
    }
    const url = asText(payload.url || metadata.url, 300);
    if (!/^https:\/\//i.test(url)) return { error: 'Webhook tests require an https URL.', status: 400 as const };
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ping: true, kind: 'webhooks' }) });
      metadata.lastDeliveryStatus = res.status;
      metadata.lastDeliveryAt = new Date().toISOString();
      detail = `webhook POST HTTP ${res.status}`;
    } catch {
      metadata.lastDeliveryStatus = 0;
      metadata.lastDeliveryAt = new Date().toISOString();
      detail = 'webhook POST failed';
    }
  } else if (action === 'merge') {
    Object.assign(metadata, mergeMetadata(metadata, payload, Number(current.revision) || 1, Number(payload.revision) || 0, userId));
  } else if (action === 'metrics' || action === 'logs' || action === 'list') {
    const { data: events } = await supabase
      .from('cloud_catalog_events')
      .select('id, action, outcome, detail, created_at')
      .eq('user_id', userId)
      .eq('kind', input.kind)
      .order('created_at', { ascending: false })
      .limit(50);
    return { resource: current, events: events || [] };
  }

  const revision = nextRevision(Number(current.revision) || 1);
  const { data, error: writeError } = await supabase
    .from('cloud_catalog_resources')
    .update({ status, metadata, revision, actor_id: userId, updated_at: new Date().toISOString() })
    .eq('id', current.id)
    .eq('user_id', userId)
    .select(RESOURCE_SELECT)
    .maybeSingle();
  if (writeError || !data) return { error: 'The desk action was not saved.', status: 503 as const };
  await writeEvent(supabase, userId, current.id, input.kind, action, detail);
  await emitDeskEvent({
    channel: channelForKind(input.kind),
    eventType: `${channelForKind(input.kind)}.${action}`,
    userId,
    recordId: current.id,
    payload: { kind: input.kind, revision, action },
  });
  return { resource: data };
}

async function writeEvent(
  supabase: Client,
  userId: string,
  resourceId: string,
  kind: string,
  action: string,
  detail: string
) {
  await supabase.from('cloud_catalog_events').insert({
    user_id: userId,
    resource_id: resourceId,
    kind,
    action,
    outcome: 'saved',
    detail: detail.slice(0, 300),
  });
}

export function channelForKind(kind: string): string {
  return `desk.${kind}`;
}
