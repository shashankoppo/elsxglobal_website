import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_PLAN = 'retainer-support-pro';
const OWNER_LEDGER_ID = 'ledger-owner-private';
const OWNER_NOTE = 'OwnerRetainerNote-KEEP-PRIVATE';
const STORED_PASSWORD = 'RetainerSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!RETAINERNODEKEY99';

const ownerRows: Record<string, Row[]> = {
  retainer_hour_ledgers: [
    {
      id: OWNER_LEDGER_ID,
      user_id: OWNER_ID,
      plan_id: OWNER_PLAN,
      period_start: '2026-12-01',
      period_end: '2026-12-31',
      hours_included: 20,
      hours_used: 4,
      status: 'open',
      service_id: 'svc-owner',
      note: OWNER_NOTE,
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
    },
  ],
};

const otherRows: Record<string, Row[]> = {
  retainer_hour_ledgers: [],
};

let visibleRows: Record<string, Row[]> = ownerRows;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];

function filterRows(table: string, filters: Array<{ col: string; val: unknown }>): Row[] {
  const rows = visibleRows[table] || [];
  return rows.filter((row) =>
    filters.every((filter) =>
      Array.isArray(filter.val)
        ? filter.val.map(String).includes(String(row[filter.col] ?? ''))
        : String(row[filter.col] ?? '') === String(filter.val ?? ''),
    ),
  );
}

function queryChain(table: string) {
  const filters: Array<{ col: string; val: unknown }> = [];
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn((cols: string) => {
    selectCalls.push({ table, cols: String(cols) });
    return q;
  });
  q.eq = vi.fn((col: string, val: unknown) => {
    eqCalls.push({ table, col, val });
    filters.push({ col, val });
    return q;
  });
  q.in = vi.fn((col: string, vals: unknown[]) => {
    const list = Array.isArray(vals) ? vals : [];
    eqCalls.push({ table, col, val: list[0] });
    filters.push({ col, val: list });
    return q;
  });
  q.order = vi.fn(self);
  q.limit = vi.fn(async () => {
    const rows = filterRows(table, filters).map((row) => {
      const out: Row = {};
      for (const key of ['id', 'plan_id', 'period_start', 'period_end', 'hours_included', 'hours_used', 'status', 'service_id']) {
        if (key in row) out[key] = row[key];
      }
      return out;
    });
    return { data: rows, error: null };
  });
  q.maybeSingle = vi.fn(async () => {
    const rows = filterRows(table, filters);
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
    throw new Error('retainers must not open a service-role client');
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
  expect(text).not.toMatch(/RetainerSecretPass-NEVER-ECHO|RETAINERNODEKEY99|OwnerRetainerNote-KEEP-PRIVATE/);
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:|"note"\s*:/);
}

describe('retainers route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/retainers/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/select\('\*'\)/);
    const helper = fs.readFileSync(path.join(ROOT, 'lib/billing/retainerHours.ts'), 'utf8');
    expect(helper).toMatch(/in\('user_id', ids\)/);
    expect(helper).toMatch(
      /from\('retainer_hour_ledgers'\)\s*\.select\('id, plan_id, period_start, period_end, hours_included, hours_used, status, service_id'\)/,
    );
    expect(helper).not.toMatch(/password|api_key|select\('\*'\)/);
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
  });
});

describe('GET /api/portal/retainers', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = ownerRows;
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/retainers/route');
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toMatch(OWNER_LEDGER_ID);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner read their own retainer hour ledgers', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/retainers/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: OWNER_LEDGER_ID,
          plan_id: OWNER_PLAN,
          hours_included: 20,
          hours_used: 4,
          remaining: 16,
        }),
      ]),
    );
    expectNoSecrets(body);
    expect(
      eqCalls.some((call) => call.table === 'retainer_hour_ledgers' && call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(true);
    for (const call of selectCalls) {
      if (call.table === 'retainer_hour_ledgers') {
        expect(call.cols).not.toMatch(/\*|password|username|api_key|note/);
      }
    }
  });

  it("does not return another user's retainer ledgers", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = otherRows;
    const { GET } = await import('@/app/api/portal/retainers/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([]);
    expect(JSON.stringify(body)).not.toMatch(OWNER_LEDGER_ID);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expect(JSON.stringify(body)).not.toMatch(OWNER_PLAN);
    expectNoSecrets(body);
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
    expect(
      eqCalls.some((call) => call.table === 'retainer_hour_ledgers' && call.col === 'user_id' && call.val === OTHER_ID),
    ).toBe(true);
  });
});
