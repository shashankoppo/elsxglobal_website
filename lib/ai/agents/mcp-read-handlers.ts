/**
 * Tier-0 MCP/Action-Gateway handlers for in-chat agent reads.
 * Mutations stay unregistered or fail closed.
 */
import type { ActionIntent } from '@/lib/action-gateway/types';
import { DomainError } from '@/lib/modules/errors';
import { getConnector, listConnectors } from '@/lib/modules/connectors';
import { getSop, listSops } from '@/lib/modules/sops/service';
import { getServiceRoleClient } from '@/lib/supabase/service-role';

type RegisterFn = (service: string, verb: string, handler: (intent: ActionIntent) => Promise<unknown>) => void;

type AnySb = ReturnType<typeof getServiceRoleClient>;

function tenantOf(intent: ActionIntent): string {
  return String(intent.actor.tenantId || intent.actor.id || '').trim();
}

function paramsOf(intent: ActionIntent): Record<string, unknown> {
  return (intent.parameters || {}) as Record<string, unknown>;
}

function sb(): AnySb {
  return getServiceRoleClient();
}

async function billingList(intent: ActionIntent, table: 'hosting_invoices' | 'hosting_orders') {
  const tenantId = tenantOf(intent);
  if (!tenantId) throw new DomainError('validation', 'tenant required', 400);
  const { data, error } = await sb()
    .from(table)
    .select('*')
    .eq('user_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new DomainError('validation', `Could not load ${table}`, 500);
  return { success: true, count: (data || []).length, rows: data || [] };
}

async function dnsGetRecords(intent: ActionIntent) {
  const tenantId = tenantOf(intent);
  const zoneKey = String(paramsOf(intent).zoneId || paramsOf(intent).domain || '').trim();
  let zoneId = '';
  if (zoneKey) {
    const byId = await sb()
      .from('cloud_dns_zones')
      .select('id, domain')
      .eq('tenant_id', tenantId)
      .eq('id', zoneKey)
      .maybeSingle();
    const zoneRow = byId.data
      ? byId.data
      : (
          await sb()
            .from('cloud_dns_zones')
            .select('id, domain')
            .eq('tenant_id', tenantId)
            .eq('domain', zoneKey.replace(/\.$/, '').toLowerCase())
            .maybeSingle()
        ).data;
    if (!zoneRow?.id) throw new DomainError('not_found', 'DNS zone not found', 404);
    zoneId = String(zoneRow.id);
  }
  let q = sb()
    .from('cloud_dns_records')
    .select('id,zone_id,name,type,content,ttl,created_at')
    .eq('tenant_id', tenantId)
    .limit(100);
  if (zoneId) q = q.eq('zone_id', zoneId);
  const { data, error } = await q;
  if (error) throw new DomainError('validation', 'Could not load DNS records', 500);
  return { success: true, zone: zoneKey || null, count: (data || []).length, records: data || [] };
}

async function kvRead(intent: ActionIntent, mode: 'get' | 'list') {
  const tenantId = tenantOf(intent);
  const namespaceId = String(paramsOf(intent).namespaceId || '').trim();
  if (!namespaceId) throw new DomainError('validation', 'namespaceId required', 400);
  const { data: ns, error: nsErr } = await sb()
    .from('cloud_kv_namespaces')
    .select('id,user_id,name')
    .eq('id', namespaceId)
    .maybeSingle();
  if (nsErr || !ns) throw new DomainError('not_found', 'KV namespace not found', 404);
  if (String(ns.user_id) !== tenantId) {
    throw new DomainError('tenant_isolation', 'KV namespace is not in this tenant', 403);
  }
  if (mode === 'get') {
    const key = String(paramsOf(intent).key || '').trim();
    if (!key) throw new DomainError('validation', 'key required', 400);
    const { data } = await sb()
      .from('cloud_kv_entries')
      .select('key,value,expires_at')
      .eq('namespace_id', namespaceId)
      .eq('key', key)
      .maybeSingle();
    return { success: true, entry: data || null };
  }
  const prefix = String(paramsOf(intent).prefix || '').trim();
  let q = sb().from('cloud_kv_entries').select('key,expires_at').eq('namespace_id', namespaceId).limit(50);
  const { data } = await q;
  const keys = (data || [])
    .map((r) => String(r.key || ''))
    .filter((k) => !prefix || k.startsWith(prefix));
  return { success: true, count: keys.length, keys };
}

let registered = false;

export function registerMcpReadHandlers(registerIntentHandler: RegisterFn): void {
  if (registered) return;
  registered = true;

  registerIntentHandler('billing', 'list_invoices', (intent) => billingList(intent, 'hosting_invoices'));
  registerIntentHandler('billing', 'list_orders', (intent) => billingList(intent, 'hosting_orders'));
  registerIntentHandler('billing', 'get_plan', async (intent) => {
    const tenantId = tenantOf(intent);
    const { data } = await sb()
      .from('hosting_services')
      .select('id,plan_id,plan_name,status,hostname')
      .eq('user_id', tenantId)
      .limit(20);
    return { success: true, services: data || [] };
  });
  registerIntentHandler('billing', 'get_usage', async (intent) => {
    const tenantId = tenantOf(intent);
    const { data, error } = await sb()
      .from('usage_records')
      .select('*')
      .eq('user_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) return { success: true, count: 0, usage: [], note: 'Usage table unavailable or empty.' };
    return { success: true, count: (data || []).length, usage: data || [] };
  });

  registerIntentHandler('platform', 'list', async (intent) => {
    const p = paramsOf(intent);
    const sopCall = /sop_runbook/i.test(String(intent.reasoningTrace || '')) || Boolean(p.slug || p.audience);
    if (sopCall) {
      const admin = sb();
      const sops = await listSops(admin, {
        category: typeof p.category === 'string' ? p.category : undefined,
        audience: (typeof p.audience === 'string' ? p.audience : 'all') as 'all',
        includeSteps: false,
      });
      return {
        success: true,
        kind: 'sops',
        count: sops.length,
        sops: sops.slice(0, 20).map((s) => ({
          slug: s.slug,
          title: s.title,
          category: s.category,
          audience: s.audience,
          kb_slug: s.kb_slug,
        })),
      };
    }
    const connectors = listConnectors({
      family: typeof p.family === 'string' ? p.family : undefined,
    }).map((c) => ({
      id: c.id,
      name: c.name,
      family: c.family,
      status: c.status,
    }));
    return { success: true, kind: 'connectors', count: connectors.length, connectors };
  });

  registerIntentHandler('platform', 'get', async (intent) => {
    const p = paramsOf(intent);
    const slug = String(p.slug || '').trim();
    const connectorId = String(p.connectorId || '').trim();
    if (slug) {
      const sop = await getSop(sb(), slug);
      if (!sop) throw new DomainError('not_found', 'SOP not found', 404);
      return { success: true, kind: 'sop', sop };
    }
    if (connectorId) {
      const connector = getConnector(connectorId);
      if (!connector) throw new DomainError('not_found', 'Connector not found', 404);
      return {
        success: true,
        kind: 'connector',
        connector: {
          id: connector.id,
          name: connector.name,
          family: connector.family,
          status: connector.status,
        },
      };
    }
    throw new DomainError('validation', 'slug or connectorId required', 400);
  });

  registerIntentHandler('dns', 'get_records', dnsGetRecords);
  registerIntentHandler('storage', 'get', (intent) => kvRead(intent, 'get'));
  registerIntentHandler('storage', 'list', (intent) => kvRead(intent, 'list'));
  registerIntentHandler('storage', 'put', async () => {
    throw new DomainError('handler_unregistered', 'KV writes stay on the portal KV desk or HTTP API.', 501);
  });
  registerIntentHandler('storage', 'delete', async (intent) => {
    const { persistCloudResourceDelete } = await import('@/lib/cloud/persistDeletes');
    return persistCloudResourceDelete(intent);
  });
  registerIntentHandler('storage', 'bulk_put', async () => {
    throw new DomainError('handler_unregistered', 'KV bulk writes stay on the portal KV desk or HTTP API.', 501);
  });
}
