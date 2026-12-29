export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createServerClient } from '@/lib/supabase/server';
import { processActionIntent } from '@/lib/action-gateway/gateway';
import { ActionIntent } from '@/lib/action-gateway/types';
import { ok, err } from '@/lib/core/api-response';
import {
  callerMayOperateCloudOwner,
  listCloudDeskOwnerIds,
  resolveCloudCreateOwnerId,
} from '@/lib/portal/cloudDeskAccess';
import { PowerDNSClient } from '@/lib/dns/powerdns';
import {
  fqdnForRecord,
  inventoryNameservers,
  sanitizePriority,
  sanitizeRecordName,
  sanitizeRecordType,
  sanitizeTtl,
  sanitizeZoneDomain,
  validateRecordContent,
  type DnsRecordType,
} from '@/lib/dns/records';

export interface DnsRecord {
  id: string;
  zoneId: string;
  type: string;
  name: string;
  fqdn: string;
  content: string;
  ttl: number;
  proxied: boolean;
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
}

type ZoneRow = {
  id: string;
  tenant_id?: string | null;
  domain: string;
  status?: string | null;
  dnssec_status?: string | null;
  nameservers?: string[] | null;
};

type RecordRow = {
  id: string;
  zone_id: string;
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

async function sessionUser(req?: NextRequest) {
  const supabase = createServerClient();
  const { getCloudRequestUser } = await import('@/lib/auth/cloudRequestUser');
  const user = await getCloudRequestUser(req);
  return { supabase, user };
}

function backendCopy(configured: boolean) {
  if (configured) {
    return {
      configured: true,
      title: 'VaultDNS adapter is configured',
      detail:
        'Zone and record changes are stored for this account and sent to the configured PowerDNS backend. Public resolution still depends on registrar nameserver delegation. This is not a global anycast DNS network.',
    };
  }
  return {
    configured: false,
    title: 'VaultDNS is not configured',
    detail:
      'Records stay in this account inventory. They are not published to an authoritative nameserver until PowerDNS is configured. Cache purge and live query graphs are unavailable.',
  };
}

function mapZone(row: ZoneRow, recordCount: number): DnsZone {
  return {
    id: row.id,
    domain: row.domain,
    status: row.status || 'pending_delegation',
    dnssec: row.dnssec_status || 'disabled',
    nameservers: inventoryNameservers(row.nameservers),
    recordCount,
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
  if (result.status !== 'executed') return { pending: ok(result, { status: result.status === 'require_step_up_auth' ? 401 : 202 }) };
  return { result };
}

async function ownedZone(
  supabase: ReturnType<typeof createServerClient>,
  tenantIds: string | string[],
  zoneKey: string
) {
  const ids = Array.isArray(tenantIds) ? tenantIds : [tenantIds];
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(zoneKey)) {
    const byId = await supabase
      .from('cloud_dns_zones')
      .select('*')
      .in('tenant_id', ids)
      .eq('id', zoneKey)
      .maybeSingle();
    if (byId.data) return byId.data as ZoneRow;
  }
  const domain = sanitizeZoneDomain(zoneKey);
  if (!domain) return null;
  const byDomain = await supabase
    .from('cloud_dns_zones')
    .select('*')
    .in('tenant_id', ids)
    .eq('domain', domain)
    .maybeSingle();
  return (byDomain.data as ZoneRow | null) || null;
}

async function publishRecord(zone: ZoneRow, record: { type: DnsRecordType; name: string; content: string; ttl: number; priority?: number | null }) {
  const pdns = new PowerDNSClient();
  if (!(await pdns.isConfigured())) return false;
  if (!(await pdns.isHealthy())) return false;
  const name = record.name === '@' ? zone.domain : fqdnForRecord(record.name, zone.domain);
  const result = await pdns.addRecord(zone.domain, {
    zoneId: zone.domain,
    type: record.type,
    name,
    content: record.content,
    ttl: record.ttl,
    prio: record.priority ?? undefined,
  });
  return result.success;
}

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to view DNS zones.', { status: 401 });
    const { blockIfUnentitledApp } = await import('@/lib/portal/loadEntitlements');
    const unpaid = await blockIfUnentitledApp(supabase, user, 'dns');
    if (unpaid) return unpaid;
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'dns')) {
      return err('FORBIDDEN', 'VaultDNS license is not active', { status: 403 });
    }
    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);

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

    const zones = zoneRows.map((z) => mapZone(z, counts.get(z.id) || 0));
    const selected = zoneKey ? await ownedZone(supabase, ownerIds, zoneKey) : zoneRows[0] || null;
    if (zoneKey && !selected) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });

    const selectedDomain = selected?.domain || '';
    const records = recordRows
      .filter((r) => !selected || r.zone_id === selected.id)
      .map((r) => {
        const zone = zoneRows.find((z) => z.id === r.zone_id);
        return mapRecord(r, zone?.domain || selectedDomain, configured);
      });

    return ok({
      source: 'database',
      backend,
      zones,
      activeZone: selectedDomain,
      activeZoneId: selected?.id || '',
      records,
    });
  } catch {
    return err('INTERNAL_ERROR', 'DNS could not be loaded.', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage DNS.', { status: 401 });
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'dns')) {
      return err('FORBIDDEN', 'VaultDNS license is not active', { status: 403 });
    }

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
        'Submit DNS actions on this endpoint. Actor identity is taken from the signed-in session.',
        { status: 400 }
      );
    }

    const { blockIfUnpaidCreate } = await import('@/lib/billing/entitlement');
    const blocked = await blockIfUnpaidCreate(user, action, { category: 'dns' });
    if (blocked) return blocked;

    const ownerIds = await listCloudDeskOwnerIds(supabase, user.id);
    const created = await resolveCloudCreateOwnerId(supabase, user.id, body.owner_id);
    if (created.error) return err('FORBIDDEN', created.error, { status: 403 });
    const tenantId = created.ownerId;
    const pdns = new PowerDNSClient();
    const configured = await pdns.isConfigured();

    if (action === 'create_zone') {
      const domain = sanitizeZoneDomain(String((typeof zone === 'object' && zone?.domain) || body.domain || ''));
      if (!domain) return err('BAD_REQUEST', 'Enter a domain such as example.com.', { status: 400 });

      const gate = await gatewayOrContinue(user.id, 'create_zone', `dns://zone/${domain}`, { domain }, options);
      if (gate.pending) return gate.pending;

      const nameservers = inventoryNameservers(null);
      const zoneId = crypto.randomUUID();
      const { error: insertError } = await supabase.from('cloud_dns_zones').insert({
        id: zoneId,
        tenant_id: tenantId,
        domain,
        status: 'pending_delegation',
        nameservers,
        dnssec_status: 'disabled',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      if (insertError) {
        const duplicate = (insertError as { code?: string }).code === '23505';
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
        try {
          await pdns.createZone(domain, nameservers);
        } catch {
          await supabase.from('cloud_dns_zones').delete().eq('id', zoneId).eq('tenant_id', tenantId);
          return err('PUBLISH_FAILED', 'The DNS adapter did not publish this zone.', { status: 503 });
        }
      }

      return ok({
        status: 'executed',
        zone: mapZone({ id: zoneId, domain, status: 'pending_delegation', dnssec_status: 'disabled', nameservers }, 0),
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

        const configuredAdapter = await pdns.isConfigured();
        const published = await publishRecord(owned, {
          type,
          name,
          content: checked.content,
          ttl,
          priority: checked.priority,
        }).catch(() => false);
        if (configuredAdapter && !published) {
          return err('PUBLISH_FAILED', 'The DNS adapter did not publish this record.', { status: 503 });
        }

        return ok({
          status: 'executed',
          record: mapRecord(
            { id: recordId, zone_id: owned.id, type, name, content: checked.content, ttl, proxied: false, priority: checked.priority },
            owned.domain,
            published
          ),
          published,
          gateway: gate.result,
        });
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
      if (insertError) return err('PERSIST_FAILED', 'The record was not saved.', { status: 503 });

      const configuredAdapter = await pdns.isConfigured();
      const published = await publishRecord(owned, {
        type,
        name,
        content: checked.content,
        ttl,
        priority: checked.priority,
      }).catch(() => false);
      if (configuredAdapter && !published) {
        await supabase.from('cloud_dns_records').delete().eq('id', newRecordId).eq('tenant_id', zoneTenant);
        return err('PUBLISH_FAILED', 'The DNS adapter did not publish this record.', { status: 503 });
      }

      return ok({
        status: 'executed',
        record: mapRecord(
          { id: newRecordId, zone_id: owned.id, type, name, content: checked.content, ttl, proxied: false, priority: checked.priority },
          owned.domain,
          published
        ),
        published,
        gateway: gate.result,
      });
    }

    if (action === 'delete_record' || action === 'remove_record') {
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

      const gate = await gatewayOrContinue(
        user.id,
        'remove_record',
        `dns://records/${recordId}`,
        { recordId },
        options
      );
      if (gate.pending) return gate.pending;

      const zone = await ownedZone(supabase, ownerIds, existingRecord.zone_id);
      if (configured && zone) {
        try {
          await pdns.deleteRecord(zone.domain, {
            id: existingRecord.id,
            zoneId: zone.domain,
            type: existingRecord.type,
            name: existingRecord.name === '@' ? zone.domain : fqdnForRecord(existingRecord.name, zone.domain),
            content: existingRecord.content,
            ttl: existingRecord.ttl,
          });
        } catch {
          return err('PUBLISH_FAILED', 'The DNS adapter did not delete this record.', { status: 503 });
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

    if (action === 'delete_zone') {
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
        try {
          await pdns.deleteZone(owned.domain);
        } catch {
          /* inventory delete still proceeds */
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
      const gate = await gatewayOrContinue(user.id, 'rectify_zone', `dns://zone/${owned.id}/cache`, { zone: owned.domain }, options);
      if (gate.pending) return gate.pending;
      const purged = await pdns.purgeCache(owned.domain);
      if (!purged.success) {
        return err('NOT_CONFIGURED', 'VaultDNS did not purge the cache.', { status: 503 });
      }
      return ok({ status: 'executed', zone: owned.domain, gateway: gate.result });
    }

    return err('BAD_REQUEST', 'Unsupported DNS action.', { status: 400 });
  } catch {
    return err('INTERNAL_ERROR', 'The DNS change could not be completed.', { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const recordId = searchParams.get('id') || searchParams.get('recordId');
    if (!recordId) return err('BAD_REQUEST', 'Record ID is required.', { status: 400 });

    const { supabase, user } = await sessionUser(req);
    if (!user) return err('UNAUTHORIZED', 'Sign in to manage DNS.', { status: 401 });
    const { deskLicenseBlocks } = await import('@/lib/licensing/gate');
    if (await deskLicenseBlocks(user, 'dns')) {
      return err('FORBIDDEN', 'VaultDNS license is not active', { status: 403 });
    }

    const { data: existingRecord } = await supabase
      .from('cloud_dns_records')
      .select('*')
      .eq('id', recordId)
      .in('tenant_id', await listCloudDeskOwnerIds(supabase, user.id))
      .maybeSingle();
    if (!existingRecord) return err('NOT_FOUND', 'DNS record not found.', { status: 404 });
    if (!(await callerMayOperateCloudOwner(supabase, user.id, String(existingRecord.tenant_id || user.id)))) {
      return err('FORBIDDEN', 'Operator seat required to delete DNS records.', { status: 403 });
    }

    const gate = await gatewayOrContinue(user.id, 'remove_record', `dns://records/${recordId}`, { recordId });
    if (gate.pending) return gate.pending;

    const zone = await ownedZone(supabase, await listCloudDeskOwnerIds(supabase, user.id), existingRecord.zone_id);
    const pdns = new PowerDNSClient();
    if ((await pdns.isConfigured()) && zone) {
      try {
        await pdns.deleteRecord(zone.domain, {
          id: existingRecord.id,
          zoneId: zone.domain,
          type: existingRecord.type,
          name: existingRecord.name === '@' ? zone.domain : fqdnForRecord(existingRecord.name, zone.domain),
          content: existingRecord.content,
          ttl: existingRecord.ttl,
        });
      } catch {
        /* inventory delete still proceeds */
      }
    }

    const { error: deleteError } = await supabase
      .from('cloud_dns_records')
      .delete()
      .eq('id', recordId)
      .eq('tenant_id', String(existingRecord.tenant_id || user.id));
    if (deleteError) return err('PERSIST_FAILED', 'The record was not deleted.', { status: 503 });
    return ok({ status: 'executed', message: 'Record deleted.', gateway: gate.result });
  } catch {
    return err('INTERNAL_ERROR', 'The DNS record could not be deleted.', { status: 500 });
  }
}
