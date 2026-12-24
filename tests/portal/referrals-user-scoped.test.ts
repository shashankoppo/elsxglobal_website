import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_CODE = 'VH-OWNERCODE';
const OWNER_REWARD_ID = 'reward-owner-private';
const OWNER_ORDER_ID = 'order-owner-private';
const STORED_PASSWORD = 'ReferralSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!REFERRALNODEKEY99';
const PAYOUT_SECRET = 'payout_ReferralPayoutSecret-NEVER-ECHO';
const WEBHOOK_SECRET = 'whsec_ReferralWebhookSecret-NEVER-ECHO';

const ownerRows: Record<string, Row[]> = {
  platform_apps: [{ id: 'referrals', enabled: true }],
  referral_codes: [
    {
      id: 'code-owner',
      user_id: OWNER_ID,
      code: OWNER_CODE,
      active: true,
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
    },
  ],
  referral_rewards: [
    {
      id: OWNER_REWARD_ID,
      attribution_id: 'attr-owner',
      referrer_user_id: OWNER_ID,
      order_id: OWNER_ORDER_ID,
      amount_paise: 20000,
      status: 'pending',
      created_at: '2026-12-20T00:00:00.000Z',
      settled_at: null,
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
      payout_secret: PAYOUT_SECRET,
      webhook_secret: WEBHOOK_SECRET,
    },
  ],
};

const otherRows: Record<string, Row[]> = {
  platform_apps: [{ id: 'referrals', enabled: true }],
  referral_codes: [],
  referral_rewards: [],
};

let visibleRows: Record<string, Row[]> = ownerRows;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
const insertCalls: Array<{ table: string; row: Row }> = [];

function project(row: Row, cols: string): Row {
  if (!cols || cols === '*') return { ...row };
  const out: Row = {};
  for (const key of cols.split(',').map((part) => part.trim())) {
    if (key in row) out[key] = row[key];
  }
  return out;
}

function filterRows(table: string, filters: Array<{ col: string; val: unknown }>): Row[] {
  const rows = visibleRows[table] || [];
  return rows.filter((row) =>
    filters.every((filter) => String(row[filter.col] ?? '') === String(filter.val ?? '')),
  );
}

function queryChain(table: string) {
  const filters: Array<{ col: string; val: unknown }> = [];
  let cols = '*';
  let pendingInsert: Row | null = null;
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn((nextCols?: string) => {
    cols = nextCols ? String(nextCols) : '*';
    selectCalls.push({ table, cols });
    return q;
  });
  q.eq = vi.fn((col: string, val: unknown) => {
    eqCalls.push({ table, col, val });
    filters.push({ col, val });
    return q;
  });
  q.order = vi.fn(self);
  q.insert = vi.fn((row: Row) => {
    pendingInsert = { ...row };
    insertCalls.push({ table, row: { ...row } });
    return q;
  });
  q.limit = vi.fn(async () => {
    const rows = filterRows(table, filters).map((row) => project(row, cols));
    return { data: rows, error: null };
  });
  q.maybeSingle = vi.fn(async () => {
    if (pendingInsert) {
      const saved: Row = {
        ...pendingInsert,
        id: pendingInsert.id || `code-${String(pendingInsert.user_id ?? '').slice(0, 8)}`,
      };
      const tableRows = visibleRows[table] || [];
      tableRows.push(saved);
      visibleRows[table] = tableRows;
      return { data: project(saved, cols), error: null };
    }
    const rows = filterRows(table, filters).map((row) => project(row, cols));
    return { data: rows[0] ?? null, error: null };
  });
  return q;
}

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => queryChain(table)),
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('referrals must not open a service-role client');
  },
}));

const ownerUser = {
  id: OWNER_ID,
  email: 'owner@example.com',
  app_metadata: { role: 'customer' },
};

const otherUser = {
  id: OTHER_ID,
  email: 'other@example.com',
  app_metadata: { role: 'customer' },
};

function expectNoSecrets(payload: unknown) {
  const text = JSON.stringify(payload ?? {});
  expect(text).not.toMatch(
    /ReferralSecretPass-NEVER-ECHO|REFERRALNODEKEY99|payout_ReferralPayoutSecret-NEVER-ECHO|whsec_ReferralWebhookSecret-NEVER-ECHO/,
  );
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:|"payout_secret"\s*:|"webhook_secret"\s*:/);
}

function cloneRows(source: Record<string, Row[]>): Record<string, Row[]> {
  return JSON.parse(JSON.stringify(source)) as Record<string, Row[]>;
}

describe('referrals route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/referrals/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/user_metadata/);
    expect(src).not.toMatch(/searchParams/);
    expect(src).not.toMatch(/body\.user_id|userId/);
    const helper = fs.readFileSync(path.join(ROOT, 'lib/growth/referrals.ts'), 'utf8');
    expect(helper).toMatch(/eq\('user_id', userId\)/);
    expect(helper).toMatch(/eq\('referrer_user_id', userId\)/);
    expect(helper).toMatch(/REFERRAL_REWARD_SELECT/);
    expect(helper).toMatch(
      /from\('referral_rewards'\)\s*\.select\(REFERRAL_REWARD_SELECT\)/,
    );
    expect(helper).not.toMatch(/password|payout_secret|webhook_secret|api_key/);
  });

  it('does not increase the service-role ratchet', () => {
    const res = spawnSync(process.execPath, ['tools/service-role-ratchet.mjs', '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(res.status).toBe(0);
    const baseline = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'docs/architecture/service-role-ratchet-baseline.json'), 'utf8'),
    ) as { count: number };
    const match = String(res.stdout || '').match(/current=(\d+)\s+baseline=(\d+)/);
    expect(match).toBeTruthy();
    expect(Number(match?.[1])).toBeLessThanOrEqual(baseline.count);
    expect(Number(match?.[1])).toBeLessThanOrEqual(89);
    expect(Number(match?.[1])).toBeLessThan(68);
  });
});

describe('GET /api/portal/referrals', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    insertCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/referrals/route');
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toMatch(OWNER_CODE);
    expect(JSON.stringify(body)).not.toMatch(OWNER_REWARD_ID);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner read their own referrals', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/referrals/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data.code).toBe(OWNER_CODE);
    expect(body.data.share_url).toContain(`ref=${OWNER_CODE}`);
    expect(body.data.rewards).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: OWNER_REWARD_ID,
          amount_paise: 20000,
          status: 'pending',
          referrer_user_id: OWNER_ID,
        }),
      ]),
    );
    expectNoSecrets(body);
    expect(
      eqCalls.some(
        (call) => call.table === 'referral_codes' && call.col === 'user_id' && call.val === OWNER_ID,
      ),
    ).toBe(true);
    expect(
      eqCalls.some(
        (call) =>
          call.table === 'referral_rewards' &&
          call.col === 'referrer_user_id' &&
          call.val === OWNER_ID,
      ),
    ).toBe(true);
    for (const call of selectCalls) {
      if (call.table === 'referral_codes' || call.table === 'referral_rewards') {
        expect(call.cols).not.toMatch(/\*|password|payout_secret|webhook_secret|api_key/);
      }
    }
  });

  it("does not return another user's referrals", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows(otherRows);
    const { GET } = await import('@/app/api/portal/referrals/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data.rewards).toEqual([]);
    expect(JSON.stringify(body)).not.toMatch(OWNER_CODE);
    expect(JSON.stringify(body)).not.toMatch(OWNER_REWARD_ID);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expect(JSON.stringify(body)).not.toMatch(OWNER_ORDER_ID);
    expectNoSecrets(body);
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
    expect(eqCalls.some((call) => call.col === 'referrer_user_id' && call.val === OWNER_ID)).toBe(
      false,
    );
    expect(
      eqCalls.some(
        (call) => call.table === 'referral_codes' && call.col === 'user_id' && call.val === OTHER_ID,
      ),
    ).toBe(true);
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0].row.user_id).toBe(OTHER_ID);
    expect(insertCalls[0].row.user_id).not.toBe(OWNER_ID);
  });
});
