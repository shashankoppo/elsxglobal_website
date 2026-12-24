import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_EVENT_NOTE = 'OwnerOffboardNote-KEEP-PRIVATE';
const STORED_PASSWORD = 'LifecycleSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!LIFECYCLENODEKEY99';

const ownerRows: Record<string, Row[]> = {
  site_settings: [{ id: 1, new_customer_purchases_open: true }],
  hosting_orders: [{ user_id: OWNER_ID, status: 'paid' }],
  hosting_services: [
    {
      user_id: OWNER_ID,
      status: 'active',
      password: STORED_PASSWORD,
      username: 'root',
      api_key: NODE_API_KEY,
    },
  ],
  support_tickets: [{ user_id: OWNER_ID, status: 'open' }],
  resellers: [{ user_id: OWNER_ID, status: 'active' }],
  partner_applications: [
    { user_id: OWNER_ID, status: 'approved', program: 'infra' },
  ],
  account_lifecycle_events: [
    {
      id: 'evt-owner',
      user_id: OWNER_ID,
      journey: 'offboard',
      stage: 'offboard_requested',
      actor: 'customer',
      note: OWNER_EVENT_NOTE,
      created_at: '2026-12-20T00:00:00.000Z',
    },
  ],
};

const otherRows: Record<string, Row[]> = {
  site_settings: [{ id: 1, new_customer_purchases_open: true }],
  hosting_orders: [],
  hosting_services: [],
  support_tickets: [],
  resellers: [],
  partner_applications: [],
  account_lifecycle_events: [],
};

let visibleRows: Record<string, Row[]> = ownerRows;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
const insertCalls: Array<{ table: string; row: Row }> = [];

function filterRows(table: string, filters: Array<{ col: string; val: unknown }>): Row[] {
  const rows = visibleRows[table] || [];
  return rows.filter((row) =>
    filters.every((filter) => String(row[filter.col] ?? '') === String(filter.val ?? '')),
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
  q.order = vi.fn(self);
  q.limit = vi.fn(self);
  q.insert = vi.fn((row: Row) => {
    insertCalls.push({ table, row });
    return Promise.resolve({ data: row, error: null });
  });
  q.maybeSingle = vi.fn(async () => {
    const rows = filterRows(table, filters);
    return { data: rows[0] ?? null, error: null };
  });
  q.then = (resolve: (value: { data: Row[]; error: null }) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve({ data: filterRows(table, filters), error: null }).then(resolve, reject);
  return q;
}

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => queryChain(table)),
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('lifecycle must not open a service-role client');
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
  expect(text).not.toMatch(/LifecycleSecretPass-NEVER-ECHO|LIFECYCLENODEKEY99/);
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:/);
}

function offboardRequest(note: string) {
  return new Request('http://localhost/api/portal/lifecycle/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'request_offboard', note }),
  });
}

describe('lifecycle route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/lifecycle/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/select\('\*'\)/);
    const load = fs.readFileSync(path.join(ROOT, 'lib/lifecycle/load.ts'), 'utf8');
    expect(load).toMatch(/eq\('user_id', userId\)/);
    expect(load).toMatch(/from\('hosting_services'\)\.select\('status'\)/);
    expect(load).not.toMatch(/password|api_key|select\('\*'\)/);
  });
});

describe('GET /api/portal/lifecycle', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    insertCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = ownerRows;
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/lifecycle/route');
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toMatch(OWNER_EVENT_NOTE);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner read their own lifecycle facts', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/lifecycle/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.userId).toBe(OWNER_ID);
    expect(body.email).toBe('owner@example.com');
    expect(body.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'evt-owner', note: OWNER_EVENT_NOTE }),
      ]),
    );
    const customer = (body.positions || []).find((row: { journeyId: string }) => row.journeyId === 'customer');
    expect(customer?.stageId).toBe('service_live');
    expectNoSecrets(body);
    expect(
      eqCalls.some((call) => call.table === 'hosting_services' && call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(true);
    expect(
      eqCalls.some((call) => call.table === 'account_lifecycle_events' && call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(true);
    for (const call of selectCalls) {
      if (call.table === 'hosting_services') {
        expect(call.cols).not.toMatch(/\*|password|username|api_key/);
      }
    }
  });

  it('does not return another user\'s lifecycle rows', async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = otherRows;
    const { GET } = await import('@/app/api/portal/lifecycle/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.userId).toBe(OTHER_ID);
    expect(body.events).toEqual([]);
    expect(JSON.stringify(body)).not.toMatch(OWNER_EVENT_NOTE);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expectNoSecrets(body);
    expect(
      eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(false);
    expect(
      eqCalls.some((call) => call.table === 'hosting_orders' && call.col === 'user_id' && call.val === OTHER_ID),
    ).toBe(true);
    expect(
      eqCalls.some((call) => call.table === 'account_lifecycle_events' && call.col === 'user_id' && call.val === OTHER_ID),
    ).toBe(true);
  });
});

describe('POST /api/portal/lifecycle', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    insertCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = ownerRows;
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/portal/lifecycle/route');
    const res = await POST(offboardRequest('Please close this hosting account after Friday.'));
    expect(res.status).toBe(401);
    expect(insertCalls).toHaveLength(0);
  });

  it('writes an offboard request only for the signed-in owner', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { POST } = await import('@/app/api/portal/lifecycle/route');
    const res = await POST(offboardRequest('Please close this hosting account after Friday.'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0].table).toBe('account_lifecycle_events');
    expect(insertCalls[0].row.user_id).toBe(OWNER_ID);
    expect(insertCalls[0].row.actor).toBe('customer');
    expectNoSecrets(body);
  });

  it('does not write an offboard request onto another user', async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    const { POST } = await import('@/app/api/portal/lifecycle/route');
    const res = await POST(offboardRequest('Please close this hosting account after Friday.'));
    expect(res.status).toBe(200);
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0].row.user_id).toBe(OTHER_ID);
    expect(insertCalls[0].row.user_id).not.toBe(OWNER_ID);
  });
});
