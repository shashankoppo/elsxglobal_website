/**
 * W1.3 — cross-user isolation for converted user-scoped call sites.
 * Proves helpers always filter by caller userId (no cross-tenant leakage via omitted eq).
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { listCdnPolicies } from '@/lib/edge/cdn/policies';
import { listWafPolicies } from '@/lib/edge/waf/policies';

const ROOT = path.resolve(__dirname, '../..');

/** Routes fully freed of createServiceClient (GET+POST or GET-only handlers). */
const FULLY_CONVERTED_ROUTES = [
  'app/api/cloud/cdn/route.ts',
  'app/api/cloud/waf/route.ts',
  'app/api/cloud/onion/route.ts',
  'app/api/cloud/billing/route.ts',
  'app/api/portal/apps/route.ts',
  'app/api/portal/lifecycle/route.ts',
  'app/api/portal/partner-settings/route.ts',
  'app/api/portal/partner-ops/route.ts',
  'app/api/portal/brand/route.ts',
  'app/api/portal/referrals/route.ts',
  'app/api/portal/retainers/route.ts',
  'app/api/portal/subscription/route.ts',
  'app/api/portal/organizations/route.ts',
  'app/api/portal/company/route.ts',
  'app/api/deal-room/route.ts',
  'app/api/marketplace/listings/route.ts',
];

function mockScopedClient(rows: Array<{ user_id: string; id: string }>) {
  const eqCalls: Array<{ col: string; val: string }> = [];
  const chain: Record<string, unknown> = {};
  chain.select = vi.fn(() => chain);
  chain.eq = vi.fn((col: string, val: string) => {
    eqCalls.push({ col, val });
    return chain;
  });
  chain.order = vi.fn(() => chain);
  chain.limit = vi.fn(async () => {
    const userEq = eqCalls.find((c) => c.col === 'user_id');
    const filtered = userEq ? rows.filter((r) => r.user_id === userEq.val) : rows;
    return { data: filtered, error: null };
  });
  chain.maybeSingle = vi.fn(async () => {
    const userEq = eqCalls.find((c) => c.col === 'user_id');
    const idEq = eqCalls.find((c) => c.col === 'id');
    const filtered = rows.filter((r) => {
      if (userEq && r.user_id !== userEq.val) return false;
      if (idEq && r.id !== idEq.val) return false;
      return true;
    });
    return { data: filtered[0] || null, error: null };
  });
  return {
    client: { from: vi.fn(() => chain) } as unknown as Parameters<typeof listCdnPolicies>[0],
    eqCalls,
  };
}

describe('W1.3 converted routes — no service_role', () => {
  for (const rel of FULLY_CONVERTED_ROUTES) {
    it(`${rel} does not call createServiceClient`, () => {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(src).not.toMatch(/createServiceClient\s*\(/);
      expect(src).toMatch(/createUserScopedClient/);
    });
  }

  it('marketplace installs GET and deal-room [id] GET are user-scoped', () => {
    const installs = fs.readFileSync(path.join(ROOT, 'app/api/marketplace/installs/route.ts'), 'utf8');
    const getInstalls = installs.slice(
      installs.indexOf('export async function GET'),
      installs.indexOf('export async function POST')
    );
    expect(getInstalls).not.toMatch(/createServiceClient/);
    expect(getInstalls).toMatch(/listUserInstallsEnriched\(supabase/);

    const room = fs.readFileSync(path.join(ROOT, 'app/api/deal-room', '[id]', 'route.ts'), 'utf8');
    const getRoom = room.slice(room.indexOf('export async function GET'), room.indexOf('export async function POST'));
    expect(getRoom).not.toMatch(/createServiceClient/);
    expect(getRoom).toMatch(/getDealRoom\(supabase/);
  });
});

describe('W1.3 cross-user list helpers', () => {
  it('listCdnPolicies returns only the caller rows', async () => {
    const rows = [
      { user_id: 'user-a', id: 'cdn-a' },
      { user_id: 'user-b', id: 'cdn-b' },
    ];
    const { client, eqCalls } = mockScopedClient(rows);
    const out = await listCdnPolicies(client, 'user-a');
    expect(eqCalls.some((c) => c.col === 'user_id' && c.val === 'user-a')).toBe(true);
    expect(out.map((r) => r.id)).toEqual(['cdn-a']);
    expect(out.some((r) => r.user_id === 'user-b')).toBe(false);
  });

  it('listWafPolicies returns only the caller rows', async () => {
    const rows = [
      { user_id: 'user-a', id: 'waf-a' },
      { user_id: 'user-b', id: 'waf-b' },
    ];
    const { client, eqCalls } = mockScopedClient(rows);
    const out = await listWafPolicies(client, 'user-a');
    expect(eqCalls.some((c) => c.col === 'user_id' && c.val === 'user-a')).toBe(true);
    expect(out.map((r) => r.id)).toEqual(['waf-a']);
    expect(out.some((r) => r.user_id === 'user-b')).toBe(false);
  });

  it('cloud billing route scopes invoices to billing owner ids', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/cloud/billing/route.ts'), 'utf8');
    expect(src).toMatch(/listBillingOwnerIds/);
    expect(src).toMatch(/\.in\(['"]user_id['"],\s*ownerIds\)/);
    expect(src).not.toMatch(/createServiceClient/);
  });

  it('portal company GET scopes iam_bindings to caller entity_id', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/company/route.ts'), 'utf8');
    const getFn = src.slice(src.indexOf('export async function GET'), src.indexOf('export async function POST'));
    expect(getFn).toMatch(/\.eq\(['"]entity_id['"],\s*auth\.userId\)/);
    expect(getFn).not.toMatch(/createServiceClient/);
  });
});
