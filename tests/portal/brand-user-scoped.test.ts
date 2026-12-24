import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const getUser = vi.fn();

type Row = Record<string, unknown>;

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const CUSTOMER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_RESELLER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_RESELLER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OWNER_BRAND = 'OwnerResellerBrand-KEEP-PRIVATE';
const OTHER_BRAND = 'OtherResellerBrand-KEEP-PRIVATE';
const STORED_PASSWORD = 'BrandSecretPass-NEVER-ECHO';
const NODE_API_KEY = 'PVEAPIToken=root@pam!BRANDNODEKEY99';
const WEBHOOK_SECRET = 'whsec_BrandWebhookSecret-NEVER-ECHO';
const GST_NUMBER = '27AABCU9603R1ZM';

const ownerReseller: Row = {
  id: OWNER_RESELLER_ID,
  user_id: OWNER_ID,
  company_name: OWNER_BRAND,
  storefront_slug: 'owner-hosting',
  status: 'active',
  brand_logo_url: 'https://cdn.example/owner.png',
  brand_support_email: 'help@owner.example',
  brand_primary_color: '#112233',
  brand_tagline: 'Owner tagline',
  brand_website_url: 'https://owner.example',
  password: STORED_PASSWORD,
  api_key: NODE_API_KEY,
  webhook_secret: WEBHOOK_SECRET,
  gst_number: GST_NUMBER,
  margin_percent: 35,
  balance_paise: 999999,
};

const otherReseller: Row = {
  id: OTHER_RESELLER_ID,
  user_id: OTHER_ID,
  company_name: OTHER_BRAND,
  storefront_slug: 'other-hosting',
  status: 'active',
  brand_logo_url: 'https://cdn.example/other.png',
  brand_support_email: 'help@other.example',
  brand_primary_color: '#445566',
  brand_tagline: 'Other tagline',
  brand_website_url: 'https://other.example',
  password: STORED_PASSWORD,
  api_key: NODE_API_KEY,
  webhook_secret: WEBHOOK_SECRET,
  gst_number: GST_NUMBER,
  margin_percent: 40,
};

const allCustomers: Row[] = [
  { reseller_id: OWNER_RESELLER_ID, customer_user_id: CUSTOMER_ID },
];

let sessionUserId: string | null = OWNER_ID;
const selectCalls: Array<{ table: string; cols: string }> = [];
const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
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

function sessionBrandRows(): Row[] {
  if (!sessionUserId) return [];
  const rows: Row[] = [];
  if (ownerReseller.user_id === sessionUserId) rows.push(ownerReseller);
  if (otherReseller.user_id === sessionUserId) rows.push(otherReseller);
  const linked = allCustomers.filter((row) => row.customer_user_id === sessionUserId);
  for (const link of linked) {
    if (link.reseller_id === OWNER_RESELLER_ID) rows.push(ownerReseller);
    if (link.reseller_id === OTHER_RESELLER_ID) rows.push(otherReseller);
  }
  return rows;
}

function publicBrandRows(): Row[] {
  return [ownerReseller, otherReseller].filter(
    (row) => row.status === 'active' && row.storefront_slug,
  );
}

function ownedResellerRows(): Row[] {
  if (!sessionUserId) return [];
  return [ownerReseller, otherReseller].filter((row) => row.user_id === sessionUserId);
}

function customerRows(): Row[] {
  if (!sessionUserId) return [];
  return allCustomers.filter((row) => row.customer_user_id === sessionUserId);
}

function tableRows(table: string): Row[] {
  if (table === 'reseller_customers') return customerRows();
  if (table === 'reseller_brand_for_session') return sessionBrandRows();
  if (table === 'reseller_public_storefront_brand') return publicBrandRows();
  if (table === 'resellers') return ownedResellerRows();
  return [];
}

function filterRows(table: string, filters: Array<{ col: string; val: unknown }>): Row[] {
  return tableRows(table).filter((row) =>
    filters.every((filter) => String(row[filter.col] ?? '') === String(filter.val ?? '')),
  );
}

function queryChain(table: string) {
  const filters: Array<{ col: string; val: unknown }> = [];
  let cols = '*';
  let pendingUpdate: Row | null = null;
  const q: Record<string, unknown> = {};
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
  q.limit = vi.fn(() => q);
  q.update = vi.fn((row: Row) => {
    pendingUpdate = { ...row };
    return q;
  });
  q.maybeSingle = vi.fn(async () => {
    if (pendingUpdate) {
      const matched = filterRows(table, filters);
      updateCalls.push({ table, row: { ...pendingUpdate }, filters: [...filters] });
      for (const row of matched) Object.assign(row, pendingUpdate);
      return { data: matched[0] ? project(matched[0], cols) : null, error: null };
    }
    const rows = filterRows(table, filters).map((row) => project(row, cols));
    return { data: rows[0] ?? null, error: null };
  });
  q.then = (
    resolve: (value: { data: unknown; error: null }) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => {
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
    throw new Error('brand must not open a service-role client');
  },
}));

vi.mock('@/lib/supabase/service-role', () => ({
  getServiceRoleClient: () => {
    throw new Error('brand must not open a service-role client');
  },
}));

const ownerUser = {
  id: OWNER_ID,
  email: 'owner@example.com',
  app_metadata: { role: 'customer' },
};

const customerUser = {
  id: CUSTOMER_ID,
  email: 'customer@example.com',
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
    /BrandSecretPass-NEVER-ECHO|BRANDNODEKEY99|whsec_BrandWebhookSecret-NEVER-ECHO|27AABCU9603R1ZM/,
  );
  expect(text).not.toMatch(/"password"\s*:|"api_key"\s*:|"webhook_secret"\s*:|"gst_number"\s*:/);
  expect(text).not.toMatch(/margin_percent|balance_paise/);
}

function getRequest(slug?: string) {
  const url = slug
    ? `http://localhost/api/portal/brand?slug=${encodeURIComponent(slug)}`
    : 'http://localhost/api/portal/brand';
  return new Request(url);
}

function putRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/brand', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function resetOwnerBrand() {
  ownerReseller.brand_tagline = 'Owner tagline';
  ownerReseller.company_name = OWNER_BRAND;
}

describe('portal brand route isolation', () => {
  it('uses the signed-in user client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/brand/route.ts'), 'utf8');
    expect(src).toMatch(/getUser/);
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/getServiceRoleClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    const helper = fs.readFileSync(path.join(ROOT, 'lib/reseller/brandContext.ts'), 'utf8');
    expect(helper).toMatch(/reseller_brand_for_session/);
    expect(helper).toMatch(/reseller_public_storefront_brand/);
    expect(helper).toMatch(/BRAND_SELECT/);
    expect(helper).not.toMatch(/select\('\*'\)/);
    expect(helper).not.toMatch(/password|webhook_secret|gst_number|margin_percent/);
    const writes = fs.readFileSync(path.join(ROOT, 'lib/modules/reseller/brand.ts'), 'utf8');
    expect(writes).toMatch(/eq\('user_id', userId\)/);
    const migration = fs.readFileSync(
      path.join(ROOT, 'supabase/migrations/20261225060000_portal_brand_customer_rls.sql'),
      'utf8',
    );
    expect(migration).toMatch(/reseller_brand_for_session/);
    expect(migration).toMatch(/reseller_public_storefront_brand/);
    expect(migration).toMatch(/brand_logo_url/);
    expect(migration).not.toMatch(/gst_number|margin_percent|password|webhook_secret|confirmed_at/);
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
    expect(Number(match?.[1])).toBeLessThanOrEqual(63);
  });
});

describe('GET /api/portal/brand', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    sessionUserId = OWNER_ID;
    resetOwnerBrand();
  });

  it('returns 401 when the caller is not signed in and no slug is given', async () => {
    sessionUserId = null;
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/brand/route');
    const res = await GET(getRequest());
    expect(res.status).toBe(401);
    const body = await res.json();
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toMatch(OWNER_BRAND);
    expect(sessionClient.from).not.toHaveBeenCalled();
  });

  it('returns public brand fields for a storefront slug without secrets', async () => {
    sessionUserId = null;
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { GET } = await import('@/app/api/portal/brand/route');
    const res = await GET(getRequest('owner-hosting'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data.brand).toEqual(
      expect.objectContaining({
        display_name: OWNER_BRAND,
        logo_url: 'https://cdn.example/owner.png',
        primary_color: '#112233',
        tagline: 'Owner tagline',
        reseller_id: null,
      }),
    );
    expectNoSecrets(body);
    expect(JSON.stringify(body)).not.toContain(OWNER_RESELLER_ID);
    expect(JSON.stringify(body)).not.toMatch(OTHER_BRAND);
    for (const call of selectCalls) {
      expect(call.cols).not.toMatch(/\*|password|webhook_secret|gst_number|api_key|margin_percent/);
    }
  });

  it('lets a linked customer read the parent reseller brand kit', async () => {
    sessionUserId = CUSTOMER_ID;
    getUser.mockResolvedValue({ data: { user: customerUser }, error: null });
    const { GET } = await import('@/app/api/portal/brand/route');
    const res = await GET(getRequest('other-hosting'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.brand.display_name).toBe(OWNER_BRAND);
    expect(body.data.brand.source).toBe('reseller_customer');
    expect(JSON.stringify(body)).not.toMatch(OTHER_BRAND);
    expectNoSecrets(body);
    expect(
      eqCalls.some(
        (call) =>
          call.table === 'reseller_customers' &&
          call.col === 'customer_user_id' &&
          call.val === CUSTOMER_ID,
      ),
    ).toBe(true);
  });

  it("does not return another reseller's brand to an unrelated caller", async () => {
    sessionUserId = OTHER_ID;
    getUser.mockResolvedValue({ data: { user: otherUser }, error: null });
    const { GET } = await import('@/app/api/portal/brand/route');
    const res = await GET(getRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.brand.display_name).toBe(OTHER_BRAND);
    expect(JSON.stringify(body)).not.toMatch(OWNER_BRAND);
    expect(JSON.stringify(body)).not.toContain(OWNER_ID);
    expectNoSecrets(body);
    expect(eqCalls.some((call) => call.col === 'user_id' && call.val === OWNER_ID)).toBe(false);
  });
});

describe('PUT /api/portal/brand', () => {
  beforeEach(() => {
    getUser.mockReset();
    selectCalls.length = 0;
    eqCalls.length = 0;
    updateCalls.length = 0;
    sessionClient.from.mockClear();
    sessionUserId = OWNER_ID;
    resetOwnerBrand();
  });

  it('returns 401 when the caller is not signed in', async () => {
    sessionUserId = null;
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    const { PUT } = await import('@/app/api/portal/brand/route');
    const res = await PUT(putRequest({ brand_tagline: 'Hijack' }));
    expect(res.status).toBe(401);
    expect(updateCalls).toHaveLength(0);
  });

  it('lets the owner update their own brand kit', async () => {
    getUser.mockResolvedValue({ data: { user: ownerUser }, error: null });
    const { PUT } = await import('@/app/api/portal/brand/route');
    const res = await PUT(
      putRequest({
        brand_tagline: 'Owner updated tagline',
        reseller_id: OTHER_RESELLER_ID,
        user_id: OTHER_ID,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.error).toBeNull();
    expect(body.data.brand.brand_tagline).toBe('Owner updated tagline');
    expectNoSecrets(body);
    expect(
      updateCalls.some(
        (call) =>
          call.table === 'resellers' &&
          call.filters.some((filter) => filter.col === 'user_id' && filter.val === OWNER_ID) &&
          call.filters.some((filter) => filter.col === 'id' && filter.val === OWNER_RESELLER_ID),
      ),
    ).toBe(true);
  });

  it("does not write another reseller's brand", async () => {
    sessionUserId = CUSTOMER_ID;
    getUser.mockResolvedValue({ data: { user: customerUser }, error: null });
    const { PUT } = await import('@/app/api/portal/brand/route');
    const res = await PUT(
      putRequest({
        brand_tagline: 'Hijacked tagline',
        reseller_id: OWNER_RESELLER_ID,
        user_id: OWNER_ID,
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expectNoSecrets(body);
    expect(updateCalls).toHaveLength(0);
    expect(ownerReseller.brand_tagline).toBe('Owner tagline');
    expect(eqCalls.some((call) => call.table === 'resellers' && call.val === OWNER_ID)).toBe(false);
  });
});
