import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  CUSTOMER_ONE_CLICK_INSTALL_SELECT,
  CUSTOMER_ONE_CLICK_LIST_SELECT,
} from '@/lib/portal/customerServices';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();
const execOverSsh = vi.fn();
const blockUnpaidCloudCreate = vi.fn();

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.order = vi.fn(self);
  q.update = vi.fn(self);
  q.maybeSingle = vi.fn(async () =>
    Array.isArray(result.data) ? { data: result.data[0] ?? null, error: result.error } : result,
  );
  q.then = (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

const FULL_PASSWORD = 'OneClickSecretPass-NEVER-ECHO';
const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const SERVICE_ID = '33333333-3333-4333-8333-333333333333';

const deliveredRow = {
  id: SERVICE_ID,
  user_id: OWNER_ID,
  plan_name: 'VPS Standard',
  hostname: 'vps-owner.example',
  domain: null,
  status: 'active',
  setup_status: 'ready',
  password: FULL_PASSWORD,
  username: 'root',
  manual_setup_notes: `password: ${FULL_PASSWORD}`,
  ip_address: '203.0.113.10',
  ssh_port: 22,
  specs_json: {},
};

let tableResults: Record<string, QueryResult> = {};
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
const updateCalls: Array<{ table: string }> = [];

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => {
    const q = queryChain(tableResults[table] || { data: null, error: null });
    const originalSelect = q.select as (...args: unknown[]) => unknown;
    const originalEq = q.eq as (...args: unknown[]) => unknown;
    const originalUpdate = q.update as (...args: unknown[]) => unknown;
    q.select = vi.fn((cols: string) => {
      selectCalls.push({ table, cols: String(cols) });
      return originalSelect(cols);
    });
    q.eq = vi.fn((col: string, val: unknown) => {
      eqCalls.push({ table, col, val });
      return originalEq(col, val);
    });
    q.update = vi.fn((...args: unknown[]) => {
      updateCalls.push({ table });
      return originalUpdate(...args);
    });
    return q;
  }),
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('one-click must not open a service-role client');
  },
}));

vi.mock('@/lib/deploy/remote-exec', () => ({
  execOverSsh: (...args: unknown[]) => execOverSsh(...args),
}));

vi.mock('@/lib/billing/entitlement', () => ({
  blockUnpaidCloudCreate: (...args: unknown[]) => blockUnpaidCloudCreate(...args),
}));

const ownerUser = {
  id: OWNER_ID,
  email: 'owner@example.com',
  app_metadata: { role: 'customer' },
};

function expectNoPassword(payload: unknown) {
  const text = JSON.stringify(payload ?? {});
  expect(text).not.toMatch(/OneClickSecretPass-NEVER-ECHO/);
  expect(text).not.toMatch(/"password"\s*:/);
}

function installRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/one-click/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('one-click allowlists', () => {
  it('keeps passwords out of the GET list select and never opens service role', () => {
    expect(CUSTOMER_ONE_CLICK_LIST_SELECT).toMatch(/id|plan_name|status|ip_address|hostname/);
    expect(CUSTOMER_ONE_CLICK_LIST_SELECT).not.toMatch(/password|username|manual_setup_notes|\*/);
    expect(CUSTOMER_ONE_CLICK_INSTALL_SELECT).toMatch(/password|username|manual_setup_notes/);
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/one-click/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).toMatch(/customerMayReceiveCredentials/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/select\('\*'\)/);
  });
});

describe('GET /api/portal/one-click', () => {
  beforeEach(() => {
    getUser.mockReset();
    execOverSsh.mockReset();
    blockUnpaidCloudCreate.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    tableResults = {
      hosting_services: { data: [deliveredRow], error: null },
    };
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/one-click/route');
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoPassword(body);
  });

  it('lists only non-secret columns and omits a leaked password', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/one-click/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.services[0].id).toBe(SERVICE_ID);
    expect(body.services[0]).not.toHaveProperty('password');
    expect(body.services[0]).not.toHaveProperty('username');
    expectNoPassword(body);
    for (const call of selectCalls) {
      expect(call.cols).not.toMatch(/\*|password|username|manual_setup_notes/);
    }
    expect(
      eqCalls.some((call) => call.table === 'hosting_services' && call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(true);
  });
});

describe('POST /api/portal/one-click', () => {
  beforeEach(() => {
    getUser.mockReset();
    execOverSsh.mockReset();
    blockUnpaidCloudCreate.mockReset();
    blockUnpaidCloudCreate.mockResolvedValue(null);
    execOverSsh.mockResolvedValue({ code: 0, stdout: 'ok', stderr: '' });
    selectCalls.length = 0;
    eqCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    tableResults = {
      hosting_services: { data: deliveredRow, error: null },
    };
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { POST } = await import('@/app/api/portal/one-click/route');
    const res = await POST(installRequest({ serviceId: SERVICE_ID, appId: 'wordpress' }));
    expect(res.status).toBe(401);
    expect(execOverSsh).not.toHaveBeenCalled();
    const body = await res.json();
    expectNoPassword(body);
  });

  it('returns 404 when another user installs on this service', async () => {
    getUser.mockResolvedValue({
      data: { user: { ...ownerUser, id: OTHER_ID } },
      error: null,
    });
    tableResults.hosting_services = { data: deliveredRow, error: null };
    const { POST } = await import('@/app/api/portal/one-click/route');
    const res = await POST(installRequest({ serviceId: SERVICE_ID, appId: 'wordpress' }));
    expect(res.status).toBe(404);
    const body = await res.json();
    expectNoPassword(body);
    expect(execOverSsh).not.toHaveBeenCalled();
    expect(updateCalls).toHaveLength(0);
  });

  it('rejects undelivered credentials and does not SSH', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    tableResults.hosting_services = {
      data: { ...deliveredRow, status: 'pending_provisioning', setup_status: 'awaiting_credentials' },
      error: null,
    };
    const { POST } = await import('@/app/api/portal/one-click/route');
    const res = await POST(installRequest({ serviceId: SERVICE_ID, appId: 'wordpress' }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expectNoPassword(body);
    expect(execOverSsh).not.toHaveBeenCalled();
    expect(updateCalls).toHaveLength(0);
  });

  it('installs only on the recorded host and never returns the password', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    execOverSsh.mockResolvedValue({
      code: 0,
      stdout: `done ${FULL_PASSWORD}`,
      stderr: '',
    });
    const { POST } = await import('@/app/api/portal/one-click/route');
    const res = await POST(installRequest({ serviceId: SERVICE_ID, appId: 'wordpress' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe('installed');
    expectNoPassword(body);
    expect(execOverSsh).toHaveBeenCalledTimes(1);
    expect(execOverSsh.mock.calls[0][0]).toMatchObject({
      host: '203.0.113.10',
      username: 'root',
      password: FULL_PASSWORD,
    });
    expect(
      eqCalls.some((call) => call.table === 'hosting_services' && call.col === 'user_id' && call.val === OWNER_ID),
    ).toBe(true);
  });

  it('refuses a client-supplied host that is not the recorded service address', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { POST } = await import('@/app/api/portal/one-click/route');
    const res = await POST(
      installRequest({
        serviceId: SERVICE_ID,
        appId: 'wordpress',
        host: 'evil.example',
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expectNoPassword(body);
    expect(execOverSsh).not.toHaveBeenCalled();
  });
});
