export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err, type ApiErrorEnvelope } from '@/lib/core/api-response';
import type { NextResponse } from 'next/server';
import { getCloudRequestUser, type CloudRequestUser } from '@/lib/auth/cloudRequestUser';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import { PowerDNSClient } from '@/lib/dns/powerdns';
import { blockIfDnsDeskBlocked } from '@/lib/dns/guard';
import { resolvePlatformNameservers, resolveZoneNameservers } from '@/lib/dns/nameservers';
import {
  fqdnForRecord,
  sanitizePriority,
  sanitizeRecordName,
  sanitizeRecordType,
  sanitizeTtl,
  sanitizeZoneDomain,
  validateRecordContent,
  type DnsRecordType,
} from '@/lib/dns/records';
import { cnameConflict } from '@/lib/dns/rrset';

export interface DnsRecord {
  id: string;
  zoneId: string;
  type: string;
  name: string;
  fqdn: string;
  content: string;
  ttl: number;
  proxied: boolean;
  proxyMode: 'dns_only';
  priority?: number;
  status: string;
}

export interface DnsZone {
  id: string;
  domain: string;
  status: string;
  dnssec: string;
  nameservers: string[];
  recordCount: number;
  syncStatus?: string | null;
}

type DnsClient = ReturnType<typeof createServerClient> | ReturnType<typeof getServiceRoleClient>;

type ZoneRow = {
  id: string;
  tenant_id?: string | null;
  domain: string;
  status?: string | null;
  dnssec_status?: string | null;
  nameservers?: string[] | null;
  sync_status?: string | null;
};

type RecordRow = {
  id: string;
  zone_id: string;
  tenant_id?: string | null;
  type: string;
  name: string;
  content: string;
  ttl?: number | null;
  proxied?: boolean | null;
  priority?: number | null;
};

type GatewayOptions = {
  confirmationToken?: string;
  stepUpAuthToken?: string;
  intentId?: string;
};

type DnsContext = {
  supabase: DnsClient;
  user: CloudRequestUser;
  ownerIds: string[];
};

async function dnsContext(req: NextRequest, method: string): Promise<DnsContext | NextResponse<ApiErrorEnvelope>> {
  const user = await getCloudRequestUser(req);
  if (!user) return err('UNAUTHORIZED', 'Sign in to manage DNS.', { status: 401 });
  const supabase = user.authMode === 'api_key' ? getServiceRoleClient() : createServerClient();
  const blocked = await blockIfDnsDeskBlocked(supabase, user, method);
  if (blocked) return blocked as NextResponse<ApiErrorEnvelope>;
  const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
  if (ownerIds.length === 0) return err('FORBIDDEN', 'No DNS account is available for this caller.', { status: 403 });
  return { supabase, user, ownerIds };
}

function backendCopy(configured: boolean) {
  if (configured) {
    return {
      configured: true,
      title: 'VaultDNS adapter is configured',
      detail:
        'Zone and record changes are stored for this account and sent to the configured PowerDNS backend. Public resolution still depends on registrar nameserver delegation. Records are DNS-only. This is not a global anycast DNS network.',
    };
  }
  return {
    configured: false,
    title: 'VaultDNS is not configured',
    detail:
      'Records stay in this account inventory. They are not published to an authoritative nameserver until PowerDNS is configured. Cache purge and live query graphs are unavailable.',
  };
}

async function mapZone(row: ZoneRow, recordCount: number): Promise<DnsZone> {
  return {
    id: row.id,
    domain: row.domain,
    status: row.status || 'pending_delegation',
    dnssec: row.dnssec_status || 'disabled',
    nameservers: await resolveZoneNameservers(row.nameservers),
    recordCount,
    syncStatus: row.sync_status || null,
  };
}

function mapRecord(row: RecordRow, zoneDomain: string, published: boolean): DnsRecord {
  return {
    id: row.id,
    zoneId: row.zone_id,
    type: row.type,
    name: row.name,
    fqdn: fqdnForRecord(row.name, zoneDomain),
    content: row.content,
    ttl: Number(row.ttl || 300),
    proxied: false,
    proxyMode: 'dns_only',
    priority: row.priority ?? undefined,
    status: published ? 'stored' : 'inventory',
  };
}

function intentFor(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  intentId?: string
): ActionIntent {
  const safeId =
    intentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)
      ? intentId
      : crypto.randomUUID();
  return {
    intentId: safeId,
    actor: { id: userId, type: 'user', tenantId: userId, roles: ['tenant_admin'] },
    targetService: 'dns',
    actionVerb: verb,
    resourceUri,
    parameters,
    idempotencyKey: `${verb}_${safeId}`,
    createdAt: new Date().toISOString(),
  };
}

async function gatewayOrContinue(
  userId: string,
  verb: string,
  resourceUri: string,
  parameters: Record<string, unknown>,
  options?: GatewayOptions
) {
  const result = await processActionIntent(
    intentFor(userId, verb, resourceUri, parameters, options?.intentId),
    {
      confirmationToken: options?.confirmationToken,
      stepUpAuthToken: options?.stepUpAuthToken,
    }
  );
  if (result.status !== 'executed') {
    const status = result.status === 'require_step_up_auth' ? 401 : 202;
    return { pending: ok(result, { status }) };
  }
  return { result };
}

async function ownedZone(supabase: DnsClient, tenantIds: string[], zoneKey: string) {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(zoneKey)) {
    const byId = await supabase
      .from('cloud_dns_zones')
      .select('*')
      .in('tenant_id', tenantIds)
      .eq('id', zoneKey)
      .maybeSingle();
    if (byId.data) return byId.data as ZoneRow;
  }
  const domain = sanitizeZoneDomain(zoneKey);
  if (!domain) return null;
  const byDomain = await supabase
    .from('cloud_dns_zones')
    .select('*')
    .in('tenant_id', tenantIds)
    .eq('domain', domain)
    .maybeSingle();
  return (byDomain.data as ZoneRow | null) || null;
}

async function markSync(
  supabase: DnsClient,
  zoneId: string,
  tenantId: string,
  patch: { sync_status: string; last_sync_error?: string | null; pdns_serial?: number | null }
) {
  await supabase
    .from('cloud_dns_zones')
    .update({
      ...patch,
      last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', zoneId)
    .eq('tenant_id', tenantId);
}

async function publishRecord(
  zone: ZoneRow,
  record: { type: DnsRecordType; name: string; content: string; ttl: number; priority?: number | null }
) {
  const pdns = new PowerDNSClient();
  if (!(await pdns.isConfigured())) return { configured: false, published: false };
  if (!(await pdns.isHealthy())) return { configured: true, published: false };
  const name = record.name === '@' ? zone.domain : fqdnForRecord(record.name, zone.domain);
  const result = await pdns.addRecord(zone.domain, {
    zoneId: zone.domain,
    type: record.type,
    name,
    content: record.content,
    ttl: record.ttl,
    prio: record.priority ?? undefined,
  });
  return { configured: true, published: Boolean(result.success) };
}

async function deletePublishedRecord(zone: ZoneRow, record: RecordRow) {
  const pdns = new PowerDNSClient();
  if (!(await pdns.isConfigured())) return { configured: false, deleted: true };
  if (!(await pdns.isHealthy())) return { configured: true, deleted: false };
  const result = await pdns.deleteRecord(zone.domain, {
    id: record.id,
    zoneId: zone.domain,
    type: record.type as DnsRecordType,
    name: record.name === '@' ? zone.domain : fqdnForRecord(record.name, zone.domain),
    content: record.content,
    ttl: Number(record.ttl || 300),
    prio: record.priority ?? undefined,
  });
  return { configured: true, deleted: Boolean(result.success) };
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await dnsContext(req, 'GET');
    if (!('supabase' in ctx)) return ctx;
    const { supabase, ownerIds } = ctx;

    const { searchParams } = new URL(req.url);
    const zoneKey = searchParams.get('zone') || searchParams.get('domain') || searchParams.get('zoneId');
    const pdns = new PowerDNSClient();
    const configured = await pdns.isConfigured();
    const backend = backendCopy(configured);

    const { data: dbZones, error: zoneError } = await supabase
      .from('cloud_dns_zones')
      .select('*')
      .in('tenant_id', ownerIds)
      .order('created_at', { ascending: true });
    if (zoneError) return err('PERSIST_FAILED', 'DNS zones could not be loaded.', { status: 503 });

    const zoneRows = (dbZones || []) as ZoneRow[];
    const { data: dbRecords, error: recordError } = await supabase
      .from('cloud_dns_records')
      .select('*')
      .in('tenant_id', ownerIds)
      .order('created_at', { ascending: true });
    if (recordError) return err('PERSIST_FAILED', 'DNS records could not be loaded.', { status: 503 });

    const recordRows = (dbRecords || []) as RecordRow[];
    const counts = new Map<string, number>();
    for (const rec of recordRows) counts.set(rec.zone_id, (counts.get(rec.zone_id) || 0) + 1);

    const zones = await Promise.all(zoneRows.map((z) => mapZone(z, counts.get(z.id) || 0)));
    const selected = zoneKey ? await ownedZone(supabase, ownerIds, zoneKey) : zoneRows[0] || null;
    if (zoneKey && !selected) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });

    const selectedDomain = selected?.domain || '';
    const records = recordRows
      .filter((r) => !selected || r.zone_id === selected.id)
      .map((r) => {
        const zone = zoneRows.find((z) => z.id === r.zone_id);
        return mapRecord(r, zone?.domain || selectedDomain, configured);
      });

    let dnssecMaterial: { ds: string[]; dnskey: string[] } | null = null;
    if (selected && selected.dnssec_status === 'active' && configured && (await pdns.isHealthy())) {
      const material = await pdns.listDnssecMaterial(selected.domain);
      if (material.success && material.data) dnssecMaterial = material.data;
    }

    return ok({
      source: 'database',
      backend,
      zones,
      activeZone: selectedDomain,
      activeZoneId: selected?.id || '',
      records,
      dnssec: dnssecMaterial,
      proxyMode: 'dns_only',
    });
  } catch {
    return err('INTERNAL_ERROR', 'DNS could not be loaded.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await dnsContext(req, 'POST');
    if (!('supabase' in ctx)) return ctx;
    const { supabase, user, ownerIds } = ctx;

    const body = await req.json().catch(() => ({}));
    const { action, record, zone, options, intent } = body as {
      action?: string;
      record?: Record<string, unknown>;
      zone?: Record<string, unknown> | string;
      options?: GatewayOptions;
      intent?: unknown;
    };

    if (intent) {
      return err(
        'BAD_REQUEST',
        'Submit DNS actions on this endpoint. Actor identity is taken from the signed-in session or API key.',
        { status: 400 }
      );
    }

    const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id);
    if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
    const tenantId = created.ownerId;
    if (!(await callerMayOperateCloudOwner(supabase, user.id, tenantId))) {
      return err('FORBIDDEN', 'Operator seat required to change DNS.', { status: 403 });
    }
    const pdns = new PowerDNSClient();
    const configured = await pdns.isConfigured();

    if (action === 'create_zone') {
      const domain = sanitizeZoneDomain(String((typeof zone === 'object' && zone?.domain) || body.domain || ''));
      if (!domain) return err('BAD_REQUEST', 'Enter a domain such as example.com.', { status: 400 });

      const gate = await gatewayOrContinue(user.id, 'create_zone', `dns://zone/${domain}`, { domain }, options);
      if (gate.pending) return gate.pending;

      const existing = await ownedZone(supabase, [tenantId], domain);
      if (existing) {
        return ok({
          status: 'executed',
          zone: await mapZone(existing, 0),
          backend: backendCopy(configured),
          gateway: gate.result,
          idempotent: true,
        });
      }

      const nameservers = await resolvePlatformNameservers();
      const zoneId = crypto.randomUUID();
      const { error: insertError } = await supabase.from('cloud_dns_zones').insert({
        id: zoneId,
        tenant_id: tenantId,
        domain,
        status: 'pending_delegation',
        nameservers,
        dnssec_status: 'disabled',
        sync_status: configured ? 'pending' : 'inventory',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      if (insertError) {
        const duplicate = (insertError as { code?: string }).code === '23505';
        if (duplicate) {
          const replay = await ownedZone(supabase, ownerIds, domain);
          if (replay) {
            return ok({
              status: 'executed',
              zone: await mapZone(replay, 0),
              backend: backendCopy(configured),
              gateway: gate.result,
              idempotent: true,
            });
          }
        }
        return err(
          duplicate ? 'CONFLICT' : 'PERSIST_FAILED',
          duplicate ? 'That domain is already registered as a zone.' : 'The zone was not saved.',
          { status: duplicate ? 409 : 503 }
        );
      }

      if (configured) {
        if (!(await pdns.isHealthy())) {
          await supabase.from('cloud_dns_zones').delete().eq('id', zoneId).eq('tenant_id', tenantId);
          return err('PUBLISH_FAILED', 'The DNS adapter is configured but did not answer a health probe.', { status: 503 });
        }
        const published = await pdns.createZone(domain, nameservers);
        if (!published.success) {
          await supabase.from('cloud_dns_zones').delete().eq('id', zoneId).eq('tenant_id', tenantId);
          return err('PUBLISH_FAILED', 'The DNS adapter did not publish this zone.', { status: 502 });
        }
        const serial = await pdns.getZoneSerial(domain);
        await markSync(supabase, zoneId, tenantId, { sync_status: 'synced', last_sync_error: null, pdns_serial: serial });
      }

      return ok({
        status: 'executed',
        zone: await mapZone({ id: zoneId, domain, status: 'pending_delegation', dnssec_status: 'disabled', nameservers }, 0),
        backend: backendCopy(configured),
        gateway: gate.result,
      });
    }

    if (action === 'create_record' || action === 'update_record') {
      const type = sanitizeRecordType(String(record?.type || ''));
      const zoneKey = String(record?.zoneId || record?.zone || (typeof zone === 'string' ? zone : zone?.id) || '');
      if (!type) return err('BAD_REQUEST', 'Choose a supported record type.', { status: 400 });
      if (!zoneKey) return err('BAD_REQUEST', 'Select a zone before saving a record.', { status: 400 });

      const owned = await ownedZone(supabase, ownerIds, zoneKey);
      if (!owned) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });
      const zoneTenant = String(owned.tenant_id || tenantId);
      if (!(await callerMayOperateCloudOwner(supabase, user.id, zoneTenant))) {
        return err('FORBIDDEN', 'Operator seat required to change DNS records.', { status: 403 });
      }

      const name = sanitizeRecordName(String(record?.name || ''), owned.domain);
      if (!name) return err('BAD_REQUEST', 'Record name must be @, a label, or a hostname in this zone.', { status: 400 });
      const ttl = sanitizeTtl(record?.ttl, 300);
      if (ttl === null) return err('BAD_REQUEST', 'TTL must be between 60 and 86400 seconds.', { status: 400 });
      const priority = sanitizePriority(record?.priority);
      const checked = validateRecordContent(type, String(record?.content || ''), priority);
      if ('error' in checked) return err('BAD_REQUEST', checked.error, { status: 400 });

      const { data: siblingRows } = await supabase
        .from('cloud_dns_records')
        .select('id, type, name')
        .eq('zone_id', owned.id)
        .eq('tenant_id', zoneTenant)
        .eq('name', name);
      const cnameError = cnameConflict((siblingRows || []) as Array<{ id: string; type: string; name: string }>, {
        id: String(record?.id || ''),
        type,
        name,
      });
      if (cnameError) return err('BAD_REQUEST', cnameError, { status: 400 });

      const verb = action === 'update_record' ? 'update_record' : 'create_record';
      const gate = await gatewayOrContinue(
        user.id,
        verb,
        `dns://zone/${owned.id}/${type}/${name}`,
        { type, name, content: checked.content, ttl, priority: checked.priority, zoneId: owned.id },
        options
      );
      if (gate.pending) return gate.pending;

      if (action === 'update_record') {
        const recordId = String(record?.id || '');
        if (!recordId) return err('BAD_REQUEST', 'Record ID is required to edit.', { status: 400 });
        const { data: existing } = await supabase
          .from('cloud_dns_records')
          .select('*')
          .eq('id', recordId)
          .eq('tenant_id', zoneTenant)
          .eq('zone_id', owned.id)
          .maybeSingle();
        if (!existing) return err('NOT_FOUND', 'DNS record not found.', { status: 404 });
        const previous = existing as RecordRow;

        const published = await publishRecord(owned, {
          type,
          name,
          content: checked.content,
          ttl,
          priority: checked.priority,
        });
        if (published.configured && !published.published) {
          await markSync(supabase, owned.id, zoneTenant, {
            sync_status: 'publish_failed',
            last_sync_error: 'record_publish_failed',
          });
          return err('PUBLISH_FAILED', 'The DNS adapter did not publish this record.', { status: 502 });
        }

        const { error: updateError } = await supabase
          .from('cloud_dns_records')
          .update({
            type,
            name,
            content: checked.content,
            ttl,
            proxied: false,
            priority: checked.priority,
            updated_at: new Date().toISOString(),
          })
          .eq('id', recordId)
          .eq('tenant_id', zoneTenant);
        if (updateError) return err('PERSIST_FAILED', 'The record was not updated.', { status: 503 });
        const identityChanged =
          previous.type !== type ||
          previous.name !== name ||
          previous.content !== checked.content ||
          Number(previous.priority || 0) !== Number(checked.priority || 0);
        if (published.published && identityChanged) {
          const removedOld = await deletePublishedRecord(owned, previous);
          if (removedOld.configured && !removedOld.deleted) {
            await markSync(supabase, owned.id, zoneTenant, {
              sync_status: 'publish_failed',
              last_sync_error: 'record_replace_failed',
            });
            return err('PUBLISH_FAILED', 'The DNS adapter did not replace the previous record value.', { status: 502 });
          }
        }
        if (published.published) {
          await markSync(supabase, owned.id, zoneTenant, { sync_status: 'synced', last_sync_error: null });
        }

        return ok({
          status: 'executed',
          record: mapRecord(
            { id: recordId, zone_id: owned.id, type, name, content: checked.content, ttl, proxied: false, priority: checked.priority },
            owned.domain,
            published.published
          ),
          published: published.published,
          gateway: gate.result,
        });
      }

      let duplicateQuery = supabase
        .from('cloud_dns_records')
        .select('*')
        .eq('tenant_id', zoneTenant)
        .eq('zone_id', owned.id)
        .eq('type', type)
        .eq('name', name)
        .eq('content', checked.content);
      if (checked.priority != null) duplicateQuery = duplicateQuery.eq('priority', checked.priority);
      const { data: duplicate } = await duplicateQuery.maybeSingle();
      if (duplicate) {
        return ok({
          status: 'executed',
          record: mapRecord(duplicate as RecordRow, owned.domain, configured),
          published: false,
          gateway: gate.result,
          idempotent: true,
        });
      }

      const published = await publishRecord(owned, {
        type,
        name,
        content: checked.content,
        ttl,
        priority: checked.priority,
      });
      if (published.configured && !published.published) {
        await markSync(supabase, owned.id, zoneTenant, {
          sync_status: 'publish_failed',
          last_sync_error: 'record_publish_failed',
        });
        return err('PUBLISH_FAILED', 'The DNS adapter did not publish this record.', { status: 502 });
      }

      const newRecordId = crypto.randomUUID();
      const { error: insertError } = await supabase.from('cloud_dns_records').insert({
        id: newRecordId,
        tenant_id: zoneTenant,
        zone_id: owned.id,
        type,
        name,
        content: checked.content,
        ttl,
        proxied: false,
        priority: checked.priority,
        created_at: new Date().toISOString(),
      });
      if (insertError) {
        if (published.published) {
          await pdns.deleteRecord(owned.domain, {
            id: newRecordId,
            zoneId: owned.domain,
            type,
            name: name === '@' ? owned.domain : fqdnForRecord(name, owned.domain),
            content: checked.content,
            ttl,
            prio: checked.priority ?? undefined,
          });
        }
        return err('PERSIST_FAILED', 'The record was not saved.', { status: 503 });
      }
      if (published.published) {
        await markSync(supabase, owned.id, zoneTenant, { sync_status: 'synced', last_sync_error: null });
      }

      return ok({
        status: 'executed',
        record: mapRecord(
          { id: newRecordId, zone_id: owned.id, type, name, content: checked.content, ttl, proxied: false, priority: checked.priority },
          owned.domain,
          published.published
        ),
        published: published.published,
        gateway: gate.result,
      });
    }

    if (action === 'delete_record' || action === 'remove_record') {
      return deleteRecordAction(supabase, user, ownerIds, tenantId, record, body, options);
    }

    if (action === 'delete_zone' || action === 'archive_zone') {
      const zoneKey = String((typeof zone === 'object' && (zone?.id || zone?.domain)) || body.zoneId || body.domain || '');
      if (!zoneKey) return err('BAD_REQUEST', 'Zone ID is required.', { status: 400 });
      const owned = await ownedZone(supabase, ownerIds, zoneKey);
      if (!owned) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });
      const zoneTenant = String(owned.tenant_id || tenantId);
      if (!(await callerMayOperateCloudOwner(supabase, user.id, zoneTenant))) {
        return err('FORBIDDEN', 'Operator seat required to delete this zone.', { status: 403 });
      }

      const gate = await gatewayOrContinue(user.id, 'archive_zone', `dns://zone/${owned.id}`, { zoneId: owned.id }, options);
      if (gate.pending) return gate.pending;

      if (configured) {
        if (!(await pdns.isHealthy())) {
          await markSync(supabase, owned.id, zoneTenant, {
            sync_status: 'delete_failed',
            last_sync_error: 'adapter_unreachable',
          });
          return err('PUBLISH_FAILED', 'The DNS adapter is configured but did not answer a health probe.', { status: 503 });
        }
        const removed = await pdns.deleteZone(owned.domain);
        if (!removed.success) {
          await markSync(supabase, owned.id, zoneTenant, {
            sync_status: 'delete_failed',
            last_sync_error: 'zone_delete_failed',
          });
          return err('PUBLISH_FAILED', 'The DNS adapter did not delete this zone. Inventory was kept.', { status: 502 });
        }
      }

      const { error: deleteError } = await supabase
        .from('cloud_dns_zones')
        .delete()
        .eq('id', owned.id)
        .eq('tenant_id', zoneTenant);
      if (deleteError) return err('PERSIST_FAILED', 'The zone was not deleted.', { status: 503 });
      return ok({ status: 'executed', message: 'Zone deleted.', gateway: gate.result });
    }

    if (action === 'rectify_zone') {
      if (!configured) {
        return err('NOT_CONFIGURED', 'VaultDNS is not configured, so the zone was not rectified.', { status: 503 });
      }
      const zoneKey = String(body.zone || (typeof zone === 'object' ? zone?.id || zone?.domain : zone) || '');
      const owned = zoneKey ? await ownedZone(supabase, ownerIds, zoneKey) : null;
      if (!owned) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String(owned.tenant_id || tenantId)))) {
        return err('FORBIDDEN', 'Operator seat required to rectify this zone.', { status: 403 });
      }
      const gate = await gatewayOrContinue(user.id, 'rectify_zone', `dns://zone/${owned.id}`, { zone: owned.domain }, options);
      if (gate.pending) return gate.pending;
      const rectified = await pdns.rectifyZone(owned.domain);
      if (!rectified.success) {
        return err('PUBLISH_FAILED', 'VaultDNS did not rectify the zone.', { status: 502 });
      }
      return ok({ status: 'executed', zone: owned.domain, gateway: gate.result });
    }

    if (action === 'purge_cache') {
      if (!configured) {
        return err('NOT_CONFIGURED', 'VaultDNS is not configured, so the cache was not purged.', { status: 503 });
      }
      const zoneKey = String(body.zone || '');
      const owned = zoneKey ? await ownedZone(supabase, ownerIds, zoneKey) : null;
      if (!owned) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });
      if (!(await callerMayOperateCloudOwner(supabase, user.id, String(owned.tenant_id || tenantId)))) {
        return err('FORBIDDEN', 'Operator seat required to purge this zone cache.', { status: 403 });
      }
      const gate = await gatewayOrContinue(user.id, 'purge_cache', `dns://zone/${owned.id}/cache`, { zone: owned.domain }, options);
      if (gate.pending) return gate.pending;
      const purged = await pdns.purgeCache(owned.domain);
      if (!purged.success) {
        return err('PUBLISH_FAILED', 'VaultDNS did not purge the cache.', { status: 502 });
      }
      return ok({ status: 'executed', zone: owned.domain, gateway: gate.result });
    }

    if (action === 'enable_dnssec' || action === 'disable_dnssec' || action === 'toggle_dnssec') {
      const zoneKey = String(body.zone || (typeof zone === 'object' ? zone?.id || zone?.domain : zone) || '');
      const owned = zoneKey ? await ownedZone(supabase, ownerIds, zoneKey) : null;
      if (!owned) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });
      const zoneTenant = String(owned.tenant_id || tenantId);
      if (!(await callerMayOperateCloudOwner(supabase, user.id, zoneTenant))) {
        return err('FORBIDDEN', 'Operator seat required to change DNSSEC.', { status: 403 });
      }
      if (!configured) {
        return err('NOT_CONFIGURED', 'VaultDNS is not configured, so DNSSEC was not changed.', { status: 503 });
      }
      const enable =
        action === 'enable_dnssec' || (action === 'toggle_dnssec' && owned.dnssec_status !== 'active');
      const verb = enable ? 'enable_dnssec' : 'disable_dnssec';
      const gate = await gatewayOrContinue(user.id, 'toggle_dnssec', `dns://zone/${owned.id}/dnssec`, { zone: owned.domain, enable }, options);
      if (gate.pending) return gate.pending;
      if (!(await pdns.isHealthy())) {
        return err('PUBLISH_FAILED', 'The DNS adapter is configured but did not answer a health probe.', { status: 503 });
      }
      const changed = enable ? await pdns.enableDNSSEC(owned.domain) : await pdns.disableDNSSEC(owned.domain);
      if (!changed.success) {
        await markSync(supabase, owned.id, zoneTenant, {
          sync_status: 'publish_failed',
          last_sync_error: 'dnssec_failed',
        });
        return err('PUBLISH_FAILED', 'The DNS adapter did not update DNSSEC.', { status: 502 });
      }
      const { error: updateError } = await supabase
        .from('cloud_dns_zones')
        .update({
          dnssec_status: enable ? 'active' : 'disabled',
          sync_status: 'synced',
          last_sync_error: null,
          last_synced_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', owned.id)
        .eq('tenant_id', zoneTenant);
      if (updateError) return err('PERSIST_FAILED', 'DNSSEC status was not saved.', { status: 503 });
      return ok({
        status: 'executed',
        action: verb,
        dnssec: enable ? 'active' : 'disabled',
        ds: enable ? changed.data?.ds || [] : [],
        dnskey: enable ? changed.data?.dnskey || [] : [],
        gateway: gate.result,
      });
    }

    return err('BAD_REQUEST', 'Unsupported DNS action.', { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The DNS change could not be completed.', { status: 500 });
  }
}

async function deleteRecordAction(
  supabase: DnsClient,
  user: CloudRequestUser,
  ownerIds: string[],
  tenantId: string,
  record: Record<string, unknown> | undefined,
  body: Record<string, unknown>,
  options?: GatewayOptions
) {
  const recordId = String(record?.id || body.record_id || body.id || '');
  if (!recordId) return err('BAD_REQUEST', 'Record ID is required for deletion.', { status: 400 });

  const { data: existingRecord } = await supabase
    .from('cloud_dns_records')
    .select('*')
    .eq('id', recordId)
    .in('tenant_id', ownerIds)
    .maybeSingle();
  if (!existingRecord) return err('NOT_FOUND', 'DNS record not found.', { status: 404 });
  const recordTenant = String(existingRecord.tenant_id || tenantId);
  if (!(await callerMayOperateCloudOwner(supabase, user.id, recordTenant))) {
    return err('FORBIDDEN', 'Operator seat required to delete DNS records.', { status: 403 });
  }
  if (String(existingRecord.type) === 'NS' && String(existingRecord.name) === '@') {
    const { data: apexNs } = await supabase
      .from('cloud_dns_records')
      .select('id')
      .eq('zone_id', existingRecord.zone_id)
      .eq('tenant_id', recordTenant)
      .eq('type', 'NS')
      .eq('name', '@');
    if ((apexNs || []).length <= 1) {
      return err('BAD_REQUEST', 'Keep at least one apex NS record on this zone.', { status: 400 });
    }
  }

  const gate = await gatewayOrContinue(user.id, 'remove_record', `dns://records/${recordId}`, { recordId }, options);
  if (gate.pending) return gate.pending;

  const zone = await ownedZone(supabase, ownerIds, existingRecord.zone_id);
  if (zone) {
    const removed = await deletePublishedRecord(zone, existingRecord as RecordRow);
    if (removed.configured && !removed.deleted) {
      await markSync(supabase, zone.id, recordTenant, {
        sync_status: 'delete_failed',
        last_sync_error: 'record_delete_failed',
      });
      return err('PUBLISH_FAILED', 'The DNS adapter did not delete this record. Inventory was kept.', { status: 502 });
    }
  }

  const { error: deleteError } = await supabase
    .from('cloud_dns_records')
    .delete()
    .eq('id', recordId)
    .eq('tenant_id', recordTenant);
  if (deleteError) return err('PERSIST_FAILED', 'The record was not deleted.', { status: 503 });
  return ok({ status: 'executed', message: 'Record deleted.', gateway: gate.result });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const forwarded = new NextRequest(req.url, {
    method: 'POST',
    headers: req.headers,
    body: JSON.stringify({ ...body, action: body.action || 'update_record' }),
  });
  return POST(forwarded);
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await dnsContext(req, 'DELETE');
    if (!('supabase' in ctx)) return ctx;
    const { searchParams } = new URL(req.url);
    const recordId = searchParams.get('id') || searchParams.get('recordId');
    const body = await req.json().catch(() => ({}));
    return deleteRecordAction(
      ctx.supabase,
      ctx.user,
      ctx.ownerIds,
      ctx.user.id,
      { id: recordId || body.record_id || body.id },
      body,
      body.options
    );
  } catch {
    return err('INTERNAL_ERROR', 'The DNS record could not be deleted.', { status: 500 });
  }
}
