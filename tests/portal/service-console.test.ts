import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  CUSTOMER_SERVICE_CONSOLE_SELECT,
  assembleCustomerServiceConsole,
} from '@/lib/portal/customerServices';
import { rememberPlatformControls } from '@/lib/platform/controlCache';

const ROOT = path.resolve(__dirname, '../..');

const requireAuth = vi.fn();

type QueryResult = { data: unknown; error: unknown };

function queryChain(result: QueryResult) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = vi.fn(self);
  q.eq = vi.fn(self);
  q.maybeSingle = vi.fn(async () =>
    Array.isArray(result.data) ? { data: result.data[0] ?? null, error: result.error } : result,
  );
  return q;
}

const FULL_PASSWORD = 'ConsoleSecretPass-NEVER-PENDING';
const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '99999999-9999-4999-8999-999999999999';
const SERVICE_ID = '33333333-3333-4333-8333-333333333333';
const CONSOLE_URL = 'https://console.example/guacamole/#/client/abc';

const deliveredRow = {
  id: SERVICE_ID,
  user_id: OWNER_ID,
  plan_name: 'VPS Standard',
  hostname: 'vps-owner.example',
  status: 'active',
  setup_status: 'ready',
  password: FULL_PASSWORD,
  username: 'root',
  manual_setup_notes: `password: ${FULL_PASSWORD}`,
  ip_address: '203.0.113.10',
  ssh_port: 22,
  os_template: 'ubuntu-24.04',
  web_console_url: CONSOLE_URL,
  access_endpoints: null,
  specs_json: null,
  next_renewal_at: '2027-01-01T00:00:00.000Z',
  renewal_date: null,
};

vi.mock('@/lib/supabase/auth-helpers', () => ({
  requireAuth: () => requireAuth(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => {
    throw new Error('service-console tests mock requireAuth');
  },
  createServiceClient: () => {
    throw new Error('service-console must not open a service-role client');
  },
}));

function ownerAuth(row: Record<string, unknown> | null, userId = OWNER_ID) {
  return {
    ok: true,
    userId,
    user: { id: userId, email: 'owner@example.com', isAdmin: false },
    supabase: {
      from: vi.fn(() => queryChain({ data: row, error: null })),
    },
  };
}

describe('assembleCustomerServiceConsole', () => {
  beforeEach(() => {
    rememberPlatformControls({});
    delete process.env.GUACAMOLE_PUBLIC_URL;
    delete process.env.NEXT_PUBLIC_GUACAMOLE_URL;
  });

  it('omits login and password until credentials are delivered', () => {
    const payload = assembleCustomerServiceConsole(
      { ...deliveredRow, status: 'pending_provisioning', setup_status: 'awaiting_credentials' },
      OWNER_ID,
    );
    expect(payload.pending).toBe(true);
    expect(payload.login).toBeNull();
    expect(payload.password).toBeNull();
    expect(payload.url).toBeNull();
    expect(JSON.stringify(payload)).not.toMatch(/ConsoleSecretPass-NEVER-PENDING/);
  });

  it('returns a staff-saved console URL to the delivered owner', () => {
    const payload = assembleCustomerServiceConsole(
      { ...deliveredRow, web_console_url: 'https://lab.elsxglobal.com/guacamole' },
      OWNER_ID,
    );
    expect(payload.pending).toBe(false);
    expect(payload.url).toBe('https://lab.elsxglobal.com/guacamole');
    expect(payload.mode).toBe('link');
  });

  it('returns console fields to the delivered owner when the launch URL is bound', () => {
    const payload = assembleCustomerServiceConsole(deliveredRow, OWNER_ID);
    expect(payload.pending).toBe(false);
    expect(payload.password).toBe(FULL_PASSWORD);
    expect(payload.login).toBe('root');
    expect(payload.url).toBe(CONSOLE_URL);
    expect(payload.serviceName).toBe('VPS Standard');
  });

  it('does not invent a console URL when Guacamole is unset and only a connection id exists', () => {
    const payload = assembleCustomerServiceConsole(
      {
        ...deliveredRow,
        web_console_url: null,
        specs_json: { guacamole_connection_id: '42' },
      },
      OWNER_ID,
    );
    expect(payload.password).toBe(FULL_PASSWORD);
    expect(payload.url).toBeNull();
    expect(payload.mode).toBe('none');
    expect(payload.reason).toMatch(/GUACAMOLE_PUBLIC_URL is not set/);
    expect(JSON.stringify(payload)).not.toMatch(/lab\.elsxglobal\.com/);
  });
});

describe('GET /api/portal/service-console', () => {
  beforeEach(() => {
    requireAuth.mockReset();
    rememberPlatformControls({});
    delete process.env.GUACAMOLE_PUBLIC_URL;
    delete process.env.NEXT_PUBLIC_GUACAMOLE_URL;
  });

  it('returns 401 when the caller is not signed in', async () => {
    requireAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
    });
    const { GET } = await import('@/app/api/portal/service-console/route');
    const res = await GET(new Request(`http://localhost/api/portal/service-console/?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(401);
  });

  it('returns 404 when another user reads the service', async () => {
    requireAuth.mockResolvedValue(ownerAuth(deliveredRow, OTHER_ID));
    const { GET } = await import('@/app/api/portal/service-console/route');
    const res = await GET(new Request(`http://localhost/api/portal/service-console/?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/ConsoleSecretPass-NEVER-PENDING/);
  });

  it('omits password for the owner while credentials are undelivered', async () => {
    requireAuth.mockResolvedValue(
      ownerAuth({ ...deliveredRow, status: 'pending_provisioning', setup_status: 'awaiting_credentials' }),
    );
    const { GET } = await import('@/app/api/portal/service-console/route');
    const res = await GET(new Request(`http://localhost/api/portal/service-console/?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = body.data || body;
    expect(payload.password).toBeNull();
    expect(payload.login).toBeNull();
    expect(payload.url).toBeNull();
    expect(payload.pending).toBe(true);
    expect(JSON.stringify(payload)).not.toMatch(/ConsoleSecretPass-NEVER-PENDING/);
  });

  it('returns console fields to the delivered owner', async () => {
    requireAuth.mockResolvedValue(ownerAuth(deliveredRow));
    const { GET } = await import('@/app/api/portal/service-console/route');
    const res = await GET(new Request(`http://localhost/api/portal/service-console/?serviceId=${SERVICE_ID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = body.data || body;
    expect(payload.password).toBe(FULL_PASSWORD);
    expect(payload.login).toBe('root');
    expect(payload.url).toBe(CONSOLE_URL);
    expect(payload.sshUser).toBe('root');
    expect(payload.staticIp).toBe('203.0.113.10');
  });

  it('uses an allowlist and owner gate instead of a full-row select', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/service-console/route.ts'), 'utf8');
    expect(src).toMatch(/requireAuth/);
    expect(src).toMatch(/CUSTOMER_SERVICE_CONSOLE_SELECT/);
    expect(src).toMatch(/customerOwnsService/);
    expect(src).not.toMatch(/select\('\*'\)/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(CUSTOMER_SERVICE_CONSOLE_SELECT).not.toMatch(/ssh_public_key/);
    const ui = fs.readFileSync(path.join(ROOT, 'app/(portal)/portal/service/[id]/console/page.tsx'), 'utf8');
    expect(ui).toMatch(/service-console/);
    expect(ui).toMatch(/payload\.pending/);
    expect(ui).toMatch(/Open console/);
    expect(ui).toMatch(/Server login/);
    expect(ui).toMatch(/Guacamole gateway/);
  });
});
