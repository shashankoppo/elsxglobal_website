import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_SUB_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_SUB_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_PLAN = 'OwnerVaultPlan-KEEP-PRIVATE';
const STORED_PASSWORD = 'SubscriptionSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!SUBNODEKEY99';
const WEBHOOK_SECRET = 'whsec_SubscriptionWebhookSecret-NEVER-ECHO';

const ownerRows: Record<string, Row[]> = {
  hosting_subscriptions: [
    {
      id: OWNER_SUB_ID,
      user_id: OWNER_ID,
      plan_name: OWNER_PLAN,
      billing_cycle: 'monthly',
      status: 'active',
      current_period_end: '2027-01-24T00:00:00.000Z',
      amount: 148000,
      currency: 'INR',
      auto_renew: true,
      service_id: 'svc-owner',
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
      webhook_secret: WEBHOOK_SECRET,
    },
  ],
};

const otherRows: Record<string, Row[]> = {
  hosting_subscriptions: [
    {
      id: OTHER_SUB_ID,
      user_id: OTHER_ID,
      plan_name: 'Other Tenant Plan',
      billing_cycle: 'monthly',
      status: 'active',
      current_period_end: '2027-02-01T00:00:00.000Z',
      amount: 99000,
      currency: 'INR',
      auto_renew: true,
      service_id: 'svc-other',
      created_at: '2026-12-02T00:00:00.000Z',
      updated_at: '2026-12-02T00:00:00.000Z',
    },
  ],
};

let visibleRows: Record<string, Row[]> = ownerRows;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
const inCalls: Array<{ table: string; col: string; val: unknown }> = [];
const updateCalls: Array<{ table: string; row: Row; filters: Array<{ col: string; val: unknown }> }> =
  [];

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
    filters.every((filter) => {
      if (Array.isArray(filter.val)) {
        return filter.val.map((item) => String(item)).includes(String(row[filter.col] ?? ''));
      }
      return String(row[filter.col] ?? '') === String(filter.val ?? '');
    }),
  );
}

function queryChain(table: string) {
  const filters: Array<{ col: string; val: unknown }> = [];
  let cols = '*';
  let pendingUpdate: Row | null = null;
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
  q.in = vi.fn((col: string, val: unknown) => {
    inCalls.push({ table, col, val });
    filters.push({ col, val });
    return q;
  });
  q.order = vi.fn(self);
  q.update = vi.fn((row: Row) => {
    pendingUpdate = { ...row };
    return q;
  });
  q.limit = vi.fn(async () => {
    const rows = filterRows(table, filters).map((row) => project(row, cols));
    return { data: rows, error: null };
  });
  q.maybeSingle = vi.fn(async () => {
    if (pendingUpdate) {
      const matched = filterRows(table, filters);
      updateCalls.push({ table, row: { ...pendingUpdate }, filters: [...filters] });
      if (!matched[0]) return { data: null, error: null };
      Object.assign(matched[0], pendingUpdate);
      return { data: project(matched[0], cols), error: null };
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
    throw new Error('subscription must not open a service-role client');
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
    /SubscriptionSecretPass-NEVER-ECHO|SUBNODEKEY99|whsec_SubscriptionWebhookSecret-NEVER-ECHO/,
  );
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:|"webhook_secret"\s*:/);
}

function getRequest(subscriptionId?: string) {
  const url = subscriptionId
    ? `http://localhost/api/portal/subscription?subscriptionId=${encodeURIComponent(subscriptionId)}`
    : 'http://localhost/api/portal/subscription';
  return new Request(url);
}

function postRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function cloneRows(source: Record<string, Row[]>): Record<string, Row[]> {
  return JSON.parse(JSON.stringify(source)) as Record<string, Row[]>;
}

describe('subscription route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/subscription/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/user_metadata/);
    expect(src).toMatch(/in\('user_id', ownerIds\)/);
    expect(src).toMatch(/listBillingOwnerIds/);
    expect(src).toMatch(/SUBSCRIPTION_SELECT/);
    expect(src).not.toMatch(/select\('\*'\)/);
    const helper = fs.readFileSync(path.join(ROOT, 'lib/billing/subscriptionLifecycle.ts'), 'utf8');
    expect(helper).toMatch(/eq\('user_id', userId\)/);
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
    expect(Number(match?.[1])).toBeLessThan(67);
  });
});

describe('GET /api/portal/subscription', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    inCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/subscription/route');
    const res = await GET(getRequest(OWNER_SUB_ID));
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toMatch(OWNER_PLAN);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner read their own subscription', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/subscription/route');
    const res = await GET(getRequest(OWNER_SUB_ID));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data.subscription).toEqual(
      expect.objectContaining({
        id: OWNER_SUB_ID,
        plan_name: OWNER_PLAN,
        auto_renew: true,
        amount: 148000,
      }),
    );
    expectNoSecrets(body);
    expect(
      inCalls.some(
        (call) =>
          call.table === 'hosting_subscriptions' &&
          call.col === 'user_id' &&
          Array.isArray(call.val) &&
          call.val.includes(OWNER_ID),
      ),
    ).toBe(true);
    for (const call of selectCalls) {
      if (call.table === 'hosting_subscriptions') {
        expect(call.cols).not.toMatch(/\*|password|webhook_secret|api_key/);
      }
    }
  });

  it("does not return another user's subscription", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows(otherRows);
    const { GET } = await import('@/app/api/portal/subscription/route');
    const res = await GET(getRequest(OWNER_SUB_ID));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(OWNER_PLAN);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expect(JSON.stringify(body)).not.toMatch(OWNER_SUB_ID);
    expectNoSecrets(body);
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
    expect(
      inCalls.some(
        (call) =>
          call.table === 'hosting_subscriptions' &&
          call.col === 'user_id' &&
          Array.isArray(call.val) &&
          call.val.includes(OTHER_ID),
      ),
    ).toBe(true);
  });
});

describe('POST /api/portal/subscription', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    inCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/portal/subscription/route');
    const res = await POST(postRequest({ subscriptionId: OWNER_SUB_ID, autoRenew: false }));
    expect(res.status).toBe(401);
    expect(updateCalls).toHaveLength(0);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner toggle their own renewal', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { POST } = await import('@/app/api/portal/subscription/route');
    const res = await POST(
      postRequest({
        subscriptionId: OWNER_SUB_ID,
        autoRenew: false,
        user_id: OTHER_ID,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.autoRenew).toBe(false);
    expectNoSecrets(body);
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0].table).toBe('hosting_subscriptions');
    expect(updateCalls[0].row.auto_renew).toBe(false);
    expect(
      updateCalls[0].filters.some((filter) => filter.col === 'id' && filter.val === OWNER_SUB_ID),
    ).toBe(true);
    expect(
      updateCalls[0].filters.some((filter) => filter.col === 'user_id' && filter.val === OWNER_ID),
    ).toBe(true);
    expect(ownerRows.hosting_subscriptions[0].auto_renew).toBe(true);
    expect(visibleRows.hosting_subscriptions[0].auto_renew).toBe(false);
  });

  it("does not toggle another user's subscription", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows({
      hosting_subscriptions: [...cloneRows(ownerRows).hosting_subscriptions, ...cloneRows(otherRows).hosting_subscriptions],
    });
    const { POST } = await import('@/app/api/portal/subscription/route');
    const res = await POST(
      postRequest({
        subscriptionId: OWNER_SUB_ID,
        autoRenew: false,
        user_id: OWNER_ID,
      }),
    );
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(OWNER_PLAN);
    expectNoSecrets(body);
    expect(updateCalls).toHaveLength(0);
    expect(visibleRows.hosting_subscriptions.find((row) => row.id === OWNER_SUB_ID)?.auto_renew).toBe(
      true,
    );
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
    expect(
      inCalls.some(
        (call) =>
          call.table === 'hosting_subscriptions' &&
          call.col === 'user_id' &&
          Array.isArray(call.val) &&
          call.val.map(String).includes(OTHER_ID) &&
          !call.val.map(String).includes(OWNER_ID),
      ),
    ).toBe(true);
  });
});
