import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GATEWAY_HONESTY,
  inspectNotice,
  recordedHits,
  sanitizeGatewayPolicy,
  sanitizeGatewaySetting,
} from '@/lib/gateway/desk';
import { gatewayEnforcementHint, gatewayPolicyMatches } from '@/lib/gateway/match';

const sql = vi.fn();

vi.mock('@/lib/zerotrust/db', () => ({
  sql: (...args: unknown[]) => sql(...args),
}));

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('gateway policy matching and desk copy', () => {
  it('matches DNS hosts, subdomains, HTTP fragments, and network host:port', () => {
    expect(gatewayPolicyMatches('dns', 'example.com', 'example.com')).toBe(true);
    expect(gatewayPolicyMatches('dns', 'example.com', 'app.example.com')).toBe(true);
    expect(gatewayPolicyMatches('dns', 'example.com', 'other.test')).toBe(false);
    expect(gatewayPolicyMatches('http', '/admin', 'http://127.0.0.1:3000/c/cdn/admin')).toBe(true);
    expect(gatewayPolicyMatches('http', '/admin', 'http://127.0.0.1:3000/c/cdn/home')).toBe(false);
    expect(gatewayPolicyMatches('network', 'db.internal:5432', 'db.internal')).toBe(true);
    expect(gatewayPolicyMatches('dns', '', 'example.com')).toBe(false);
  });

  it('requires a real match, mode, and action before a policy can be saved', () => {
    expect(sanitizeGatewayPolicy({ policyMode: 'dns', match: 'gw-block.test', actionNote: 'block' }).ok).toBe(true);
    expect(sanitizeGatewayPolicy({ policyMode: 'smtp', match: 'gw-block.test', actionNote: 'block' }).ok).toBe(false);
    expect(sanitizeGatewayPolicy({ policyMode: 'dns', match: '', actionNote: 'block' }).ok).toBe(false);
    expect(sanitizeGatewaySetting('actionNote', 'drop').ok).toBe(false);
    expect(sanitizeGatewaySetting('match', 'office.example').ok).toBe(true);
  });

  it('keeps inspect hits unpublished until a match is stored and stays honest about enforcement', () => {
    expect(recordedHits([{ metadata: {} }, { metadata: { hits: '' } }])).toBeNull();
    expect(recordedHits([{ metadata: { hits: '2' } }, { metadata: { hits: 3 } }])).toBe(5);
    expect(inspectNotice({ matched: false })).toMatch(/did not match/i);
    expect(inspectNotice({ matched: true, hits: 4, decision: 'block-recorded' })).toMatch(/\/c\/ and \/w\//);
    expect(inspectNotice({ matched: true, hits: 4, decision: 'block-recorded' })).not.toMatch(/not attached/i);
    expect(GATEWAY_HONESTY).toMatch(/reject public \/c\/ and \/w\//i);
    expect(GATEWAY_HONESTY).toMatch(/not a network firewall appliance, Tor gateway, or global edge fleet/i);
    expect(gatewayEnforcementHint('block', 'recorded')).toMatch(/403/);
    expect(gatewayEnforcementHint('block', 'disabled')).toMatch(/skip/i);
  });

  it('keeps the dedicated desk, APIs, and inspect copy aligned with runtime', () => {
    const desk = read('components/portal/desks/gatewayConsole.tsx');
    const catalogDesk = read('components/zerotrust/catalogRecordDesk.tsx');
    const enforce = read('lib/gateway/enforce.ts');
    const cdn = read('app/c/[name]/[[...path]]/route.ts');
    const worker = read('app/w/[name]/[[...path]]/route.ts');
    expect(desk).toMatch(/Save gateway policy/);
    expect(desk).toMatch(/Inspect target/);
    expect(desk).toMatch(/LeafLoadingPanel/);
    expect(desk).toMatch(/label="Gateway"/);
    expect(desk).toMatch(/No gateway policies/);
    expect(desk).toMatch(/No gateway events/);
    expect(desk).toMatch(/LeafErrorPanel/);
    expect(desk).toMatch(/rowsFromGatewayPayload/);
    expect(desk).toMatch(/loadSeq/);
    expect(desk).toMatch(/liveEdgeEnforce/);
    expect(desk).not.toMatch(/CatalogRecordDesk/);
    expect(catalogDesk).toMatch(/spec\.kind === 'gateway'/);
    expect(catalogDesk).not.toMatch(/Live \/w and \/c enforcement is not attached/);
    expect(enforce).toMatch(/inspectGatewayRequest/);
    expect(cdn).toMatch(/inspectGatewayRequest/);
    expect(worker).toMatch(/inspectGatewayRequest/);
  });
});

describe('gateway /c/ /w/ enforcement', () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it('blocks a matching enabled policy and skips disabled or non-block rows', async () => {
    const { inspectGatewayRequest } = await import('@/lib/gateway/enforce');
    sql.mockResolvedValueOnce([
      { id: '11111111-1111-4111-8111-111111111111', name: 'office', status: 'disabled', metadata: { policyMode: 'dns', match: 'gw-block.test', actionNote: 'block' } },
      { id: '22222222-2222-4222-8222-222222222222', name: 'record-only', status: 'recorded', metadata: { policyMode: 'dns', match: 'gw-block.test', actionNote: 'record' } },
      { id: '33333333-3333-4333-8333-333333333333', name: 'live-block', status: 'recorded', metadata: { policyMode: 'dns', match: 'gw-block.test', actionNote: 'block' } },
    ]);
    sql.mockResolvedValueOnce([]);
    const blocked = await inspectGatewayRequest({
      userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      url: 'http://127.0.0.1:3000/c/demo/',
      host: 'gw-block.test:443',
    });
    expect(blocked).toEqual({ action: 'block', rule: 'gateway:gw-block.test' });
    expect(sql).toHaveBeenCalledTimes(2);
    expect(String(sql.mock.calls[1]?.[0] || '')).toMatch(/cloud_catalog_events/);

    sql.mockResolvedValueOnce([
      { id: '33333333-3333-4333-8333-333333333333', name: 'live-block', status: 'disabled', metadata: { policyMode: 'dns', match: 'gw-block.test', actionNote: 'block' } },
    ]);
    const allowed = await inspectGatewayRequest({
      userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      url: 'http://127.0.0.1:3000/c/demo/',
      host: 'gw-block.test',
    });
    expect(allowed).toEqual({ action: 'allow', rule: '' });
  });
});
