import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyRisk } from '@/lib/action-gateway/risk-classifier';
import { dispatchRegisteredHandler } from '@/lib/modules/intelligence/handlerRegistry';
import { inventoryNameservers, normalizeNameserverList } from '@/lib/dns/records';
import { canonicalRrContent, cnameConflict, mergeRrset, removeRrMember } from '@/lib/dns/rrset';
import { VAULTHOST_MCP_TOOLS } from '@/lib/mcp/server';
import type { ActionIntent } from '@/lib/action-gateway/types';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

function intent(partial: Partial<ActionIntent>): ActionIntent {
  return {
    intentId: '00000000-0000-4000-8000-0000000000aa',
    actor: { id: '11111111-1111-4111-8111-111111111111', type: 'user', tenantId: '11111111-1111-4111-8111-111111111111', roles: ['tenant_admin'] },
    targetService: 'dns',
    actionVerb: 'create_zone',
    resourceUri: 'dns://zone/example.com',
    parameters: {},
    idempotencyKey: 'dns-test-key',
    createdAt: new Date().toISOString(),
    ...partial,
  };
}

describe('VaultDNS hardening', () => {
  it('registers route-persist handlers for DNS writes', async () => {
    for (const verb of ['create_zone', 'create_record', 'update_record', 'remove_record', 'archive_zone', 'rectify_zone', 'toggle_dnssec', 'purge_cache']) {
      const result = await dispatchRegisteredHandler(intent({ actionVerb: verb }));
      expect(result).toMatchObject({ executeInRoute: true });
    }
  });

  it('classifies DNS risk tiers from the control-plane table', () => {
    expect(classifyRisk(intent({ actionVerb: 'create_zone' })).riskTier).toBe(1);
    expect(classifyRisk(intent({ actionVerb: 'create_record' })).riskTier).toBe(1);
    expect(classifyRisk(intent({ actionVerb: 'update_record', parameters: { type: 'A', name: 'www' } })).riskTier).toBe(1);
    expect(classifyRisk(intent({ actionVerb: 'update_record', parameters: { type: 'MX', name: '@' } })).riskTier).toBe(2);
    expect(classifyRisk(intent({ actionVerb: 'rectify_zone' })).riskTier).toBe(1);
    expect(classifyRisk(intent({ actionVerb: 'toggle_dnssec' })).riskTier).toBe(2);
    expect(classifyRisk(intent({ actionVerb: 'remove_record' })).riskTier).toBe(2);
    expect(classifyRisk(intent({ actionVerb: 'archive_zone' })).riskTier).toBe(3);
    expect(classifyRisk(intent({ actionVerb: 'purge_cache' })).riskTier).toBe(3);
  });

  it('never returns an empty nameserver list', () => {
    expect(normalizeNameserverList('')).toEqual([]);
    expect(inventoryNameservers([])).toEqual(['ns1.vaulthost.cloud', 'ns2.vaulthost.cloud']);
    expect(inventoryNameservers(['NS1.Example.COM.'])).toEqual(['ns1.example.com']);
  });

  it('keeps registrar DNS, secret handling, and API-key isolation in source', () => {
    const domains = read('app/api/portal/domains/route.ts');
    expect(domains).toMatch(/dns-list/);
    expect(domains).toMatch(/runRegistrarDns/);

    const dns = read('lib/cloud/http/dns.ts');
    expect(dns).toMatch(/authMode === 'api_key'/);
    expect(dns).toMatch(/getServiceRoleClient/);
    expect(dns).toMatch(/listCloudDeskOwnerIds/);
    expect(dns).toMatch(/published.success/);
    expect(dns).toMatch(/Inventory was kept/);
    expect(dns).toMatch(/enable_dnssec/);
    expect(dns).toMatch(/proxyMode: 'dns_only'/);
    expect(dns).not.toMatch(/powerdns_api_key/);

    expect(read('app/api/portal/server-action/route.ts')).toMatch(/410/);
    expect(read('lib/dns/publish.ts')).not.toMatch(/status: 'published'/);
    expect(read('scripts/dns-authority.mjs')).toMatch(/archived/);
    expect(read('lib/dns/guard.ts')).toMatch(/dns-starter entitles the desk without issuing a license SKU/);
  });

  it('keeps sibling values when merging and removing RRset members', () => {
    const first = { content: canonicalRrContent('A', '203.0.113.10') };
    const second = { content: canonicalRrContent('A', '203.0.113.11') };
    const merged = mergeRrset([first], second);
    expect(merged).toHaveLength(2);
    expect(removeRrMember(merged, first.content).map((row) => row.content)).toEqual([second.content]);
    expect(canonicalRrContent('MX', 'mail.example.com', 10)).toBe('10 mail.example.com.');
  });

  it('rejects CNAME coexistence on the same name', () => {
    expect(
      cnameConflict([{ id: '1', type: 'A', name: 'www' }], { type: 'CNAME', name: 'www' })
    ).toMatch(/CNAME/);
    expect(
      cnameConflict([{ id: '1', type: 'CNAME', name: 'www' }], { type: 'A', name: 'www' })
    ).toMatch(/CNAME/);
  });

  it('keeps MCP DNS read-only', async () => {
    const tool = VAULTHOST_MCP_TOOLS.find((row) => row.name === 'vaulthost_dns_manage');
    expect(tool?.inputSchema.properties.action.enum).toEqual(['get_records']);
    await expect(dispatchRegisteredHandler(intent({ actionVerb: 'add_record' }))).rejects.toThrow(/DNS writes stay/);
  });
});
