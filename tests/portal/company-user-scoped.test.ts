import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();
const pgQuery = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const MEMBER_ID = '33333333-3333-4333-8333-333333333333';
const INVITEE_ID = '44444444-4444-4444-8444-444444444444';
const OWNER_SEAT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_SEAT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_SEAT_USER = MEMBER_ID;
const OTHER_SEAT_USER = '55555555-5555-4555-8555-555555555555';
const STORED_PASSWORD = 'CompanySecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!COMPANYNODEKEY99';
const WEBHOOK_SECRET = 'whsec_CompanyWebhookSecret-NEVER-ECHO';
const INVITE_EMAIL = 'invitee@example.com';

const ownerRows: Record<string, Row[]> = {
  iam_bindings: [
    {
      id: OWNER_SEAT_ID,
      user_id: OWNER_SEAT_USER,
      entity_type: 'customer',
      entity_id: OWNER_ID,
      role: 'viewer',
      granted_by: OWNER_ID,
      created_at: '2026-12-01T00:00:00.000Z',
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
      webhook_secret: WEBHOOK_SECRET,
    },
  ],
};

const otherRows: Record<string, Row[]> = {
  iam_bindings: [
    {
      id: OTHER_SEAT_ID,
      user_id: OTHER_SEAT_USER,
      entity_type: 'customer',
      entity_id: OTHER_ID,
      role: 'operator',
      granted_by: OTHER_ID,
      created_at: '2026-12-02T00:00:00.000Z',
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
      webhook_secret: WEBHOOK_SECRET,
    },
  ],
};

let visibleRows: Record<string, Row[]> = ownerRows;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
const upsertCalls: Array<{ table: string; row: Row }> = [];
const updateCalls: Array<{ table: string; row: Row; filters: Array<{ col: string; val: unknown }> }> = [];

function splitSelect(cols: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  for (const ch of cols) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function project(row: Row, cols: string): Row {
  if (!cols || cols === '*') return { ...row };
  const out: Row = {};
  for (const part of splitSelect(cols)) {
    if (part in row) out[part] = row[part];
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
  let pendingUpdate: Row | null = null;
  const q: Record<string, unknown> = {};
  const self = () => q;
  const result = () => ({
    data: filterRows(table, filters).map((row) => project(row, cols)),
    error: null,
  });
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
  q.upsert = vi.fn(async (row: Row) => {
    upsertCalls.push({ table, row: { ...row } });
    const list = visibleRows[table] || [];
    list.push({
      id: 'upserted-seat',
      created_at: '2026-12-24T00:00:00.000Z',
      ...row,
    });
    visibleRows[table] = list;
    return { data: row, error: null };
  });
  q.update = vi.fn((row: Row) => {
    pendingUpdate = { ...row };
    return q;
  });
  q.delete = vi.fn(() => {
    pendingUpdate = { __delete: true };
    return q;
  });
  q.maybeSingle = vi.fn(async () => {
    if (pendingUpdate) {
      const matched = filterRows(table, filters);
      if (pendingUpdate.__delete) {
        if (!matched[0]) return { data: null, error: null };
        visibleRows[table] = (visibleRows[table] || []).filter((row) => row.id !== matched[0].id);
        return { data: project(matched[0], cols), error: null };
      }
      updateCalls.push({ table, row: { ...pendingUpdate }, filters: [...filters] });
      if (!matched[0]) return { data: null, error: null };
      Object.assign(matched[0], pendingUpdate);
      return { data: project(matched[0], cols), error: null };
    }
    const rows = result().data;
    return { data: rows[0] ?? null, error: null };
  });
  q.then = (resolve: (value: { data: Row[]; error: null }) => unknown) => resolve(result());
  return q;
}

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => queryChain(table)),
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('company must not open a service-role client');
  },
}));

vi.mock('@/lib/db/pgFallback', () => ({
  withPgClient: async (fn: (client: { query: typeof pgQuery }) => Promise<unknown>) =>
    fn({ query: pgQuery }),
}));

const ownerUser = {
  id: OWNER_ID,
  email: 'owner@example.com',
  app_metadata: { role: 'customer' },
};

const memberUser = {
  id: MEMBER_ID,
  email: 'member@example.com',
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
    /CompanySecretPass-NEVER-ECHO|COMPANYNODEKEY99|whsec_CompanyWebhookSecret-NEVER-ECHO/,
  );
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:|"webhook_secret"\s*:/);
}

function postRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/company', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function putRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/company', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function cloneRows(source: Record<string, Row[]>): Record<string, Row[]> {
  return JSON.parse(JSON.stringify(source)) as Record<string, Row[]>;
}

describe('company route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/company/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/user_metadata/);
    expect(src).toMatch(/eq\('entity_id', auth\.userId\)/);
    expect(src).toMatch(/SEAT_SELECT/);
    expect(src).not.toMatch(/select\('\*'\)/);
    expect(src).toMatch(/withPgClient/);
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
    expect(Number(match?.[1])).toBeLessThan(66);
  });
});

describe('GET /api/portal/company', () => {
  beforeEach(() => {
    getUser.mockReset();
    pgQuery.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    upsertCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/company/route');
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toContain(OWNER_SEAT_ID);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner list seats on their own company', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/company/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accountId).toBe(OWNER_ID);
    expect(body.seats).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: OWNER_SEAT_ID,
          user_id: OWNER_SEAT_USER,
          role: 'viewer',
        }),
      ]),
    );
    expectNoSecrets(body);
    expect(
      eqCalls.some(
        (call) => call.table === 'iam_bindings' && call.col === 'entity_id' && call.val === OWNER_ID,
      ),
    ).toBe(true);
    for (const call of selectCalls) {
      if (call.table === 'iam_bindings') {
        expect(call.cols).not.toMatch(/\*|password|webhook_secret|api_key/);
      }
    }
  });

  it("lets a member list seats on their own company, not the owner's", async () => {
    getUser.mockResolvedValue({ data: { user: memberUser }, error: null });
    visibleRows = cloneRows({
      iam_bindings: [
        ...cloneRows(ownerRows).iam_bindings,
        {
          id: 'member-own-seat',
          user_id: INVITEE_ID,
          entity_type: 'customer',
          entity_id: MEMBER_ID,
          role: 'billing',
          granted_by: MEMBER_ID,
          created_at: '2026-12-03T00:00:00.000Z',
        },
      ],
    });
    const { GET } = await import('@/app/api/portal/company/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accountId).toBe(MEMBER_ID);
    expect(JSON.stringify(body)).toContain('member-own-seat');
    expect(JSON.stringify(body)).not.toContain(OWNER_SEAT_ID);
    expectNoSecrets(body);
    expect(
      eqCalls.some((call) => call.col === 'entity_id' && call.val === OWNER_ID),
    ).toBe(false);
    expect(
      eqCalls.some(
        (call) => call.table === 'iam_bindings' && call.col === 'entity_id' && call.val === MEMBER_ID,
      ),
    ).toBe(true);
  });

  it("does not return another company's seats", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows(otherRows);
    const { GET } = await import('@/app/api/portal/company/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain(OWNER_SEAT_ID);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expectNoSecrets(body);
    expect(eqCalls.some((call) => call.col === 'entity_id' && call.val === OWNER_ID)).toBe(false);
    expect(
      eqCalls.some(
        (call) => call.table === 'iam_bindings' && call.col === 'entity_id' && call.val === OTHER_ID,
      ),
    ).toBe(true);
  });
});

describe('POST /api/portal/company', () => {
  beforeEach(() => {
    getUser.mockReset();
    pgQuery.mockReset();
    pgQuery.mockResolvedValue({ rows: [{ id: INVITEE_ID }] });
    selectCalls.length = 0;
    eqCalls.length = 0;
    upsertCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/portal/company/route');
    const res = await POST(postRequest({ email: INVITE_EMAIL, role: 'viewer' }));
    expect(res.status).toBe(401);
    expect(upsertCalls).toHaveLength(0);
    expect(pgQuery).not.toHaveBeenCalled();
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner add a seat on their own company', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { POST } = await import('@/app/api/portal/company/route');
    const res = await POST(
      postRequest({
        email: INVITE_EMAIL,
        role: 'billing',
        entity_id: OTHER_ID,
        accountId: OTHER_ID,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expectNoSecrets(body);
    expect(upsertCalls).toHaveLength(1);
    expect(upsertCalls[0].table).toBe('iam_bindings');
    expect(upsertCalls[0].row).toEqual(
      expect.objectContaining({
        user_id: INVITEE_ID,
        entity_type: 'customer',
        entity_id: OWNER_ID,
        role: 'billing',
        granted_by: OWNER_ID,
      }),
    );
    expect(upsertCalls[0].row.entity_id).not.toBe(OTHER_ID);
  });

  it('lets a member add a seat on their own company', async () => {
    getUser.mockResolvedValue({ data: { user: memberUser }, error: null });
    const { POST } = await import('@/app/api/portal/company/route');
    const res = await POST(postRequest({ email: INVITE_EMAIL, role: 'viewer', entity_id: OWNER_ID }));
    expect(res.status).toBe(200);
    expect(upsertCalls).toHaveLength(1);
    expect(upsertCalls[0].row.entity_id).toBe(MEMBER_ID);
    expect(upsertCalls[0].row.granted_by).toBe(MEMBER_ID);
    expect(upsertCalls[0].row.entity_id).not.toBe(OWNER_ID);
  });

  it("does not write a seat onto another company's account", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows({
      iam_bindings: [...cloneRows(ownerRows).iam_bindings, ...cloneRows(otherRows).iam_bindings],
    });
    const { POST } = await import('@/app/api/portal/company/route');
    const res = await POST(
      postRequest({
        email: INVITE_EMAIL,
        role: 'operator',
        entity_id: OWNER_ID,
        accountId: OWNER_ID,
      }),
    );
    expect(res.status).toBe(200);
    expectNoSecrets(await res.json());
    expect(upsertCalls).toHaveLength(1);
    expect(upsertCalls[0].row.entity_id).toBe(OTHER_ID);
    expect(upsertCalls[0].row.entity_id).not.toBe(OWNER_ID);
    expect(visibleRows.iam_bindings.find((row) => row.id === OWNER_SEAT_ID)?.role).toBe('viewer');
  });
});

describe('PUT /api/portal/company', () => {
  beforeEach(() => {
    getUser.mockReset();
    pgQuery.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    upsertCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { PUT } = await import('@/app/api/portal/company/route');
    const res = await PUT(putRequest({ id: OWNER_SEAT_ID, role: 'operator' }));
    expect(res.status).toBe(401);
    expect(updateCalls).toHaveLength(0);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner update a seat on their own company', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { PUT } = await import('@/app/api/portal/company/route');
    const res = await PUT(
      putRequest({
        id: OWNER_SEAT_ID,
        role: 'operator',
        entity_id: OTHER_ID,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.seat).toEqual(
      expect.objectContaining({
        id: OWNER_SEAT_ID,
        role: 'operator',
      }),
    );
    expectNoSecrets(body);
    expect(updateCalls).toHaveLength(1);
    expect(
      updateCalls[0].filters.some((filter) => filter.col === 'entity_id' && filter.val === OWNER_ID),
    ).toBe(true);
    expect(visibleRows.iam_bindings[0].role).toBe('operator');
  });

  it("does not update another company's seat", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows({
      iam_bindings: [...cloneRows(ownerRows).iam_bindings, ...cloneRows(otherRows).iam_bindings],
    });
    const { PUT } = await import('@/app/api/portal/company/route');
    const res = await PUT(
      putRequest({
        id: OWNER_SEAT_ID,
        role: 'billing',
        entity_id: OWNER_ID,
      }),
    );
    expect(res.status).toBe(404);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toContain(OWNER_SEAT_USER);
    expect(visibleRows.iam_bindings.find((row) => row.id === OWNER_SEAT_ID)?.role).toBe('viewer');
    if (updateCalls.length > 0) {
      expect(
        updateCalls[0].filters.some((filter) => filter.col === 'entity_id' && filter.val === OTHER_ID),
      ).toBe(true);
      expect(
        updateCalls[0].filters.some((filter) => filter.col === 'entity_id' && filter.val === OWNER_ID),
      ).toBe(false);
    }
    expect(
      eqCalls.some(
        (call) => call.table === 'iam_bindings' && call.col === 'entity_id' && call.val === OTHER_ID,
      ),
    ).toBe(true);
    expect(eqCalls.some((call) => call.col === 'entity_id' && call.val === OWNER_ID)).toBe(false);
  });
});

describe('DELETE /api/portal/company', () => {
  beforeEach(() => {
    getUser.mockReset();
    pgQuery.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    upsertCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('lets the owner remove a seat on their own company', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { DELETE } = await import('@/app/api/portal/company/route');
    const res = await DELETE(new Request(`http://localhost/api/portal/company?id=${OWNER_SEAT_ID}`));
    expect(res.status).toBe(200);
    expect(visibleRows.iam_bindings.find((row) => row.id === OWNER_SEAT_ID)).toBeUndefined();
  });

  it("does not remove another company's seat", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows({
      iam_bindings: [...cloneRows(ownerRows).iam_bindings, ...cloneRows(otherRows).iam_bindings],
    });
    const { DELETE } = await import('@/app/api/portal/company/route');
    const res = await DELETE(new Request(`http://localhost/api/portal/company?id=${OWNER_SEAT_ID}`));
    expect(res.status).toBe(404);
    expect(visibleRows.iam_bindings.find((row) => row.id === OWNER_SEAT_ID)?.role).toBe('viewer');
  });
});
