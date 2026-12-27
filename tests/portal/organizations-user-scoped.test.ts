import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_ORG_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_ORG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_ORG_NAME = 'OwnerAgency-KEEP-PRIVATE';
const OTHER_ORG_NAME = 'OtherAgency-KEEP-PRIVATE';
const OWNER_MEMBER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OTHER_MEMBER_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const STORED_PASSWORD = 'OrgSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!ORGNODEKEY99';
const WEBHOOK_SECRET = 'whsec_OrgWebhookSecret-NEVER-ECHO';
const INVITE_TOKEN = 'org_invite_token_NEVER_ECHO';

const ownerRows: Record<string, Row[]> = {
  organization_members: [
    {
      id: OWNER_MEMBER_ID,
      org_id: OWNER_ORG_ID,
      user_id: OWNER_ID,
      role: 'owner',
      status: 'active',
      invited_email: 'owner@example.com',
      created_at: '2026-12-01T00:00:00.000Z',
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
      webhook_secret: WEBHOOK_SECRET,
      invite_token: INVITE_TOKEN,
      organizations: {
        id: OWNER_ORG_ID,
        name: OWNER_ORG_NAME,
        slug: 'owner-agency',
        billing_email: 'billing@example.com',
        gst_number: '22AAAAA0000A1Z5',
        status: 'active',
      },
    },
  ],
  organizations: [
    {
      id: OWNER_ORG_ID,
      name: OWNER_ORG_NAME,
      slug: 'owner-agency',
      created_by: OWNER_ID,
      status: 'active',
    },
  ],
};

const otherRows: Record<string, Row[]> = {
  organization_members: [
    {
      id: OTHER_MEMBER_ID,
      org_id: OTHER_ORG_ID,
      user_id: OTHER_ID,
      role: 'owner',
      status: 'active',
      invited_email: 'other@example.com',
      created_at: '2026-12-02T00:00:00.000Z',
      organizations: {
        id: OTHER_ORG_ID,
        name: OTHER_ORG_NAME,
        slug: 'other-agency',
        status: 'active',
      },
    },
  ],
  organizations: [
    {
      id: OTHER_ORG_ID,
      name: OTHER_ORG_NAME,
      slug: 'other-agency',
      created_by: OTHER_ID,
      status: 'active',
    },
  ],
};

let visibleRows: Record<string, Row[]> = ownerRows;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];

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
    const nested = part.match(/^(\w+)\((.*)\)$/);
    if (nested) {
      const key = nested[1];
      const inner = nested[2];
      const value = row[key];
      out[key] = value && typeof value === 'object' ? project(value as Row, inner) : value ?? null;
      continue;
    }
    if (part in row) out[part] = row[part];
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
  q.in = vi.fn((col: string, val: unknown) => {
    filters.push({ col, val });
    return q;
  });
  q.order = vi.fn(self);
  q.limit = vi.fn(async () => result());
  q.maybeSingle = vi.fn(async () => {
    const rows = result().data;
    return { data: rows[0] ?? null, error: null };
  });
  q.then = (resolve: (value: { data: Row[]; error: null }) => unknown) => resolve(result());
  return q;
}

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => queryChain(table)),
  rpc: vi.fn(async () => ({ data: 0, error: null })),
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('organizations must not open a service-role client');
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
    /OrgSecretPass-NEVER-ECHO|ORGNODEKEY99|whsec_OrgWebhookSecret-NEVER-ECHO|org_invite_token_NEVER_ECHO/,
  );
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:|"webhook_secret"\s*:|"invite_token"\s*:/);
}

function postRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/organizations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function cloneRows(source: Record<string, Row[]>): Record<string, Row[]> {
  return JSON.parse(JSON.stringify(source)) as Record<string, Row[]>;
}

describe('organizations route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/organizations/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/user_metadata/);
    const helper = fs.readFileSync(path.join(ROOT, 'lib/orgs/service.ts'), 'utf8');
    expect(helper).toMatch(/eq\('user_id', userId\)/);
    expect(helper).not.toMatch(/select\('\*'\)/);
    expect(helper).not.toMatch(/createServiceClient/);
    expect(helper).not.toMatch(/SERVICE_ROLE/);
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

describe('GET /api/portal/organizations', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/organizations/route');
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toMatch(OWNER_ORG_NAME);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets a member read their own organization', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/organizations/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.memberships).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          org_id: OWNER_ORG_ID,
          user_id: OWNER_ID,
          role: 'owner',
        }),
      ]),
    );
    expect(JSON.stringify(body)).toMatch(OWNER_ORG_NAME);
    expect(JSON.stringify(body)).not.toMatch(OTHER_ORG_NAME);
    expectNoSecrets(body);
    expect(
      eqCalls.some(
        (call) =>
          call.table === 'organization_members' && call.col === 'user_id' && call.val === OWNER_ID,
      ),
    ).toBe(true);
    for (const call of selectCalls) {
      if (call.table === 'organization_members') {
        expect(call.cols).not.toMatch(/\*|password|webhook_secret|api_key|invite_token/);
      }
    }
  });

  it("does not return another user's organization", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows(otherRows);
    const { GET } = await import('@/app/api/portal/organizations/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(OWNER_ORG_NAME);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expect(JSON.stringify(body)).not.toMatch(OWNER_ORG_ID);
    expectNoSecrets(body);
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
    expect(
      eqCalls.some(
        (call) =>
          call.table === 'organization_members' && call.col === 'user_id' && call.val === OTHER_ID,
      ),
    ).toBe(true);
  });
});

describe('POST /api/portal/organizations', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows({
      organization_members: [
        ...cloneRows(ownerRows).organization_members,
        ...cloneRows(otherRows).organization_members,
      ],
      organizations: [...cloneRows(ownerRows).organizations, ...cloneRows(otherRows).organizations],
    });
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/portal/organizations/route');
    const res = await POST(postRequest({ action: 'list_members', org_id: OWNER_ORG_ID }));
    expect(res.status).toBe(401);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets a member list members of their own organization', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    visibleRows = cloneRows(ownerRows);
    const { POST } = await import('@/app/api/portal/organizations/route');
    const res = await POST(postRequest({ action: 'list_members', org_id: OWNER_ORG_ID }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.members).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: OWNER_MEMBER_ID,
          org_id: OWNER_ORG_ID,
          user_id: OWNER_ID,
        }),
      ]),
    );
    expectNoSecrets(body);
  });

  it("does not load another organization's roster or budget", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows(otherRows);
    const { POST } = await import('@/app/api/portal/organizations/route');
    const roster = await POST(
      postRequest({
        action: 'list_members',
        org_id: OWNER_ORG_ID,
        user_id: OWNER_ID,
      }),
    );
    expect(roster.status).toBe(404);
    const rosterBody = await roster.json();
    expect(JSON.stringify(rosterBody)).not.toMatch(OWNER_ORG_NAME);
    expect(JSON.stringify(rosterBody)).not.toContain(OWNER_MEMBER_ID);
    expectNoSecrets(rosterBody);

    const budget = await POST(
      postRequest({
        action: 'get_budget',
        org_id: OWNER_ORG_ID,
      }),
    );
    expect(budget.status).toBe(404);
    const budgetBody = await budget.json();
    expect(JSON.stringify(budgetBody)).not.toMatch(OWNER_ORG_NAME);
    expectNoSecrets(budgetBody);
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
    expect(
      eqCalls.some(
        (call) =>
          call.table === 'organization_members' && call.col === 'user_id' && call.val === OTHER_ID,
      ),
    ).toBe(true);
  });
});
