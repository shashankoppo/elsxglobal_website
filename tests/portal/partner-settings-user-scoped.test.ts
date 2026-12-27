import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_RESELLER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_RESELLER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_DISPLAY = 'OwnerPartnerBrand-KEEP-PRIVATE';
const OWNER_NOTES = 'OwnerPartnerNotes-KEEP-PRIVATE';
const STORED_PASSWORD = 'PartnerSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!PARTNERNODEKEY99';
const WEBHOOK_SECRET = 'whsec_PartnerWebhookSecret-NEVER-ECHO';
const GST_NUMBER = '27AABCU9603R1ZM';

const ownerRows: Record<string, Row[]> = {
  partner_collaboration_settings: [
    {
      id: 'settings-owner',
      user_id: OWNER_ID,
      reseller_id: OWNER_RESELLER_ID,
      program: 'reseller',
      display_name: OWNER_DISPLAY,
      support_email: 'partners@example.com',
      escalation_email: 'escalate@example.com',
      timezone: 'Asia/Kolkata',
      preferred_locale: 'en-IN',
      notify_orders: true,
      notify_payouts: true,
      notify_deal_rooms: true,
      allow_customer_invites: true,
      allow_api_keys: true,
      brand_logo_url: 'https://cdn.example/owner.png',
      brand_primary_color: '#112233',
      brand_tagline: 'Owner tagline',
      brand_website_url: 'https://owner.example',
      notes: OWNER_NOTES,
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
      webhook_secret: WEBHOOK_SECRET,
    },
  ],
  resellers: [
    {
      id: OWNER_RESELLER_ID,
      user_id: OWNER_ID,
      company_name: OWNER_DISPLAY,
      brand_logo_url: 'https://cdn.example/owner.png',
      brand_support_email: 'partners@example.com',
      brand_primary_color: '#112233',
      brand_tagline: 'Owner tagline',
      brand_website_url: 'https://owner.example',
      program: 'reseller',
      password: STORED_PASSWORD,
      api_key: NODE_API_KEY,
      webhook_secret: WEBHOOK_SECRET,
      gst_number: GST_NUMBER,
      margin_percent: 35,
      status: 'active',
    },
  ],
  partner_applications: [
    {
      id: 'app-owner',
      user_id: OWNER_ID,
      program: 'reseller',
      company_name: OWNER_DISPLAY,
      status: 'authorized',
      review_note: null,
      regions: 'IN-West',
      capacity_summary: 'Owner capacity',
      message: 'Owner apply',
    },
  ],
};

const otherRows: Record<string, Row[]> = {
  partner_collaboration_settings: [],
  resellers: [],
  partner_applications: [
    {
      id: 'app-other',
      user_id: OTHER_ID,
      program: 'reseller',
      company_name: 'OtherPartner',
      status: 'authorized',
      review_note: null,
      regions: null,
      capacity_summary: null,
      message: null,
    },
  ],
};

let visibleRows: Record<string, Row[]> = ownerRows;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
const upsertCalls: Array<{ table: string; row: Row }> = [];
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
    filters.every((filter) => String(row[filter.col] ?? '') === String(filter.val ?? '')),
  );
}

function queryChain(table: string) {
  const filters: Array<{ col: string; val: unknown }> = [];
  let cols = '*';
  let pendingUpsert: Row | null = null;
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
  q.order = vi.fn(() => q);
  q.limit = vi.fn(() => q);
  q.upsert = vi.fn((row: Row) => {
    pendingUpsert = { ...row };
    upsertCalls.push({ table, row: { ...row } });
    return q;
  });
  q.update = vi.fn((row: Row) => {
    pendingUpdate = { ...row };
    return q;
  });
  q.maybeSingle = vi.fn(async () => {
    const rows = filterRows(table, filters).map((row) => project(row, cols));
    return { data: rows[0] ?? null, error: null };
  });
  q.single = vi.fn(async () => {
    if (pendingUpsert) {
      const saved: Row = {
        ...pendingUpsert,
        id: pendingUpsert.id || `settings-${String(pendingUpsert.user_id ?? '').slice(0, 8)}`,
      };
      const tableRows = visibleRows[table] || [];
      const idx = tableRows.findIndex(
        (row) =>
          String(row.user_id) === String(saved.user_id) &&
          String(row.program) === String(saved.program),
      );
      if (idx >= 0) tableRows[idx] = { ...tableRows[idx], ...saved };
      else tableRows.push(saved);
      visibleRows[table] = tableRows;
      return { data: project(saved, cols), error: null };
    }
    const rows = filterRows(table, filters).map((row) => project(row, cols));
    return { data: rows[0] ?? null, error: null };
  });
  q.then = (resolve: (value: { data: unknown; error: null }) => unknown, reject?: (reason: unknown) => unknown) => {
    if (pendingUpdate) {
      const matched = filterRows(table, filters);
      updateCalls.push({ table, row: { ...pendingUpdate }, filters: [...filters] });
      for (const row of matched) Object.assign(row, pendingUpdate);
      return Promise.resolve({ data: matched, error: null }).then(resolve, reject);
    }
    const rows = filterRows(table, filters).map((row) => project(row, cols));
    return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
  };
  return q;
}

const sessionClient = {
  auth: { getUser },
  from: vi.fn((table: string) => queryChain(table)),
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => sessionClient,
  createServiceClient: () => {
    throw new Error('partner-settings must not open a service-role client');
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
    /PartnerSecretPass-NEVER-ECHO|PARTNERNODEKEY99|whsec_PartnerWebhookSecret-NEVER-ECHO|27AABCU9603R1ZM/,
  );
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:|"webhook_secret"\s*:|"gst_number"\s*:/);
  expect(text).not.toMatch(/margin_percent/);
}

function getRequest(program = 'reseller') {
  return new Request(`http://localhost/api/portal/partner-settings?program=${program}`);
}

function putRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/partner-settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function cloneRows(source: Record<string, Row[]>): Record<string, Row[]> {
  return JSON.parse(JSON.stringify(source)) as Record<string, Row[]>;
}

describe('partner-settings route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/partner-settings/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/user_metadata/);
    const helper = fs.readFileSync(path.join(ROOT, 'lib/partners/collaborationSettings.ts'), 'utf8');
    expect(helper).toMatch(/eq\('user_id', userId\)/);
    expect(helper).toMatch(/COLLABORATION_SETTINGS_SELECT/);
    expect(helper).not.toMatch(/select\('\*'\)/);
    expect(helper).not.toMatch(/password|webhook_secret|gst_number|(?<!allow_)api_key/);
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
    expect(Number(match?.[1])).toBeLessThan(70);
  });
});

describe('GET /api/portal/partner-settings', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    upsertCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/partner-settings/route');
    const res = await GET(getRequest());
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toMatch(OWNER_DISPLAY);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner read their own collaboration settings', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { GET } = await import('@/app/api/portal/partner-settings/route');
    const res = await GET(getRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data.settings).toEqual(
      expect.objectContaining({
        user_id: OWNER_ID,
        display_name: OWNER_DISPLAY,
        notes: OWNER_NOTES,
        program: 'reseller',
      }),
    );
    expectNoSecrets(body);
    expect(
      eqCalls.some(
        (call) =>
          call.table === 'partner_collaboration_settings' &&
          call.col === 'user_id' &&
          call.val === OWNER_ID,
      ),
    ).toBe(true);
    for (const call of selectCalls) {
        expect(call.cols).not.toMatch(/\*|password|webhook_secret|gst_number|(?<!allow_)api_key/);
    }
  });

  it("does not return another user's collaboration settings", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows(otherRows);
    const { GET } = await import('@/app/api/portal/partner-settings/route');
    const res = await GET(getRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.settings.user_id).toBe(OTHER_ID);
    expect(body.data.settings.display_name).toBeNull();
    expect(JSON.stringify(body)).not.toMatch(OWNER_DISPLAY);
    expect(JSON.stringify(body)).not.toMatch(OWNER_NOTES);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expectNoSecrets(body);
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
    expect(
      eqCalls.some(
        (call) =>
          call.table === 'partner_collaboration_settings' &&
          call.col === 'user_id' &&
          call.val === OTHER_ID,
      ),
    ).toBe(true);
  });
});

describe('PUT /api/portal/partner-settings', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    upsertCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    visibleRows = cloneRows(ownerRows);
  });

  it('returns 401 when the caller is not signed in', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { PUT } = await import('@/app/api/portal/partner-settings/route');
    const res = await PUT(putRequest({ display_name: 'Hijack' }));
    expect(res.status).toBe(401);
    expect(upsertCalls).toHaveLength(0);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('lets the owner update their own collaboration settings', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { PUT } = await import('@/app/api/portal/partner-settings/route');
    const res = await PUT(
      putRequest({
        program: 'reseller',
        display_name: 'Owner Updated Brand',
        notes: 'updated notes',
        user_id: OTHER_ID,
        reseller_id: OTHER_RESELLER_ID,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data.settings.user_id).toBe(OWNER_ID);
    expect(body.data.settings.display_name).toBe('Owner Updated Brand');
    expect(body.data.settings.reseller_id).toBe(OWNER_RESELLER_ID);
    expectNoSecrets(body);
    expect(upsertCalls).toHaveLength(1);
    expect(upsertCalls[0].row.user_id).toBe(OWNER_ID);
    expect(upsertCalls[0].row.reseller_id).toBe(OWNER_RESELLER_ID);
    expect(
      updateCalls.some(
        (call) =>
          call.table === 'resellers' &&
          call.filters.some((filter) => filter.col === 'user_id' && filter.val === OWNER_ID),
      ),
    ).toBe(true);
  });

  it("does not write another user's collaboration settings", async () => {
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    visibleRows = cloneRows(otherRows);
    const { PUT } = await import('@/app/api/portal/partner-settings/route');
    const res = await PUT(
      putRequest({
        program: 'reseller',
        display_name: 'Other Tenant Brand',
        user_id: OWNER_ID,
        reseller_id: OWNER_RESELLER_ID,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.settings.user_id).toBe(OTHER_ID);
    expect(body.data.settings.reseller_id).toBeNull();
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expect(JSON.stringify(body)).not.toMatch(OWNER_DISPLAY);
    expectNoSecrets(body);
    expect(upsertCalls).toHaveLength(1);
    expect(upsertCalls[0].row.user_id).toBe(OTHER_ID);
    expect(upsertCalls[0].row.user_id).not.toBe(OWNER_ID);
    expect(upsertCalls[0].row.reseller_id).not.toBe(OWNER_RESELLER_ID);
    expect(updateCalls.some((call) => call.table === 'resellers')).toBe(false);
  });
});
