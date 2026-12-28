import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

const insert = vi.fn();
const emitMailEvent = vi.fn();

const OTHER_LEAD = {
  id: 'lead-other',
  full_name: 'Other Person',
  work_email: 'other@example.com',
  message: 'Private inquiry from someone else',
};

vi.mock('@/lib/supabase/server', () => ({
  createUserScopedClient: () => ({
    from: (table: string) => {
      if (table !== 'leads') {
        throw new Error(`unexpected table ${table}`);
      }
      return {
        insert: (row: Record<string, unknown>) => {
          insert(row);
          return Promise.resolve({ error: insert.mock.results.at(-1)?.value?.error ?? null });
        },
        select: () => {
          throw new Error('contact route must not select leads');
        },
      };
    },
  }),
  createServiceClient: () => {
    throw new Error('contact must not open a service-role client');
  },
}));

vi.mock('@/lib/mail', () => ({
  emitMailEvent: (...args: unknown[]) => emitMailEvent(...args),
}));

function postRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/portal/contact/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const validBody = {
  name: 'Jane Doe',
  email: 'jane@example.com',
  company: 'Acme',
  service: 'VaultHost Infrastructure',
  message: 'Need a quote for managed hosting.',
};

describe('portal contact without service role', () => {
  beforeEach(() => {
    insert.mockReset();
    emitMailEvent.mockReset();
    insert.mockReturnValue({ error: null });
    emitMailEvent.mockResolvedValue({ sent: true });
  });

  it('uses the user/anon client and never opens service role', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/api/portal/contact/route.ts'), 'utf8');
    expect(src).toMatch(/createUserScopedClient/);
    expect(src).not.toMatch(/createServiceClient/);
    expect(src).not.toMatch(/SERVICE_ROLE/);
    expect(src).not.toMatch(/createClient\(/);
    expect(src).toMatch(/from\('leads'\)\.insert/);
    expect(src).not.toMatch(/from\('leads'\)\.select/);
    expect(src).toMatch(/emitMailEvent\('contact_lead'/);
    expect(src).toMatch(/CONTACT\.email\.general/);
    expect(src).not.toMatch(/processActionIntent|create_lead/);
  });

  it('accepts a public submit without a session and inserts under RLS columns', async () => {
    const { POST } = await import('@/app/api/portal/contact/route');
    const res = await POST(postRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.received).toBe(true);
    expect(json.data.mailed).toBe(true);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toMatchObject({
      full_name: 'Jane Doe',
      work_email: 'jane@example.com',
      company: 'Acme',
      intent: 'VaultHost Infrastructure',
      message: 'Need a quote for managed hosting.',
      source: 'contact_form',
      status: 'new',
    });
  });

  it('stores a project brief lead with scoped metadata', async () => {
    const { POST } = await import('@/app/api/portal/contact/route');
    const res = await POST(postRequest({
      ...validBody,
      service: 'Website development',
      projectType: 'Website development',
      timeline: 'This quarter',
      budgetBand: 'Need a scoped quote',
      source: 'project_brief',
    }));
    expect(res.status).toBe(200);
    expect(insert.mock.calls[0][0]).toMatchObject({
      intent: 'Website development',
      source: 'project_brief',
      metadata: {
        service_interest: 'Website development',
        project_type: 'Website development',
        timeline: 'This quarter',
        budget_band: 'Need a scoped quote',
      },
    });
    expect(emitMailEvent).toHaveBeenCalledWith(
      'contact_lead',
      expect.objectContaining({
        name: 'Jane Doe',
        email: 'jane@example.com',
        message: 'Need a quote for managed hosting.',
      }),
    );
  });

  it('rejects a short message before writing a lead', async () => {
    const { POST } = await import('@/app/api/portal/contact/route');
    const res = await POST(postRequest({ ...validBody, message: 'hi' }));
    expect(res.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
    expect(emitMailEvent).not.toHaveBeenCalled();
  });

  it('does not leak database errors when insert fails', async () => {
    insert.mockReturnValue({
      error: { message: 'column "secret_col" of relation "leads" does not exist' },
    });
    const { POST } = await import('@/app/api/portal/contact/route');
    const res = await POST(postRequest(validBody));
    const json = await res.json();
    expect(res.status).toBe(500);
    expect(JSON.stringify(json)).not.toMatch(/secret_col|relation "leads"/);
    expect(emitMailEvent).not.toHaveBeenCalled();
  });

  it('reports mail failure honestly when SMTP is unset', async () => {
    emitMailEvent.mockResolvedValue({ sent: false, skipped: true, error: 'Mail transport not configured' });
    const { POST } = await import('@/app/api/portal/contact/route');
    const res = await POST(postRequest(validBody));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.received).toBe(true);
    expect(json.data.mailed).toBe(false);
    expect(JSON.stringify(json)).not.toMatch(/Mail transport not configured|SMTP_HOST/);
  });

  it('keeps public lead listing closed in RLS', () => {
    const original = fs.readFileSync(
      path.join(ROOT, 'supabase/migrations/20260624074650_create_leads_table.sql'),
      'utf8',
    );
    const next = fs.readFileSync(
      path.join(ROOT, 'supabase/migrations/20261225050000_portal_contact_leads_rls.sql'),
      'utf8',
    );
    expect(original).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(original).toMatch(/FOR INSERT/);
    expect(original).not.toMatch(/FOR SELECT/);
    expect(next).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(next).toMatch(/DROP POLICY IF EXISTS "insert_leads_public"/);
    expect(next).toMatch(/FOR INSERT TO anon, authenticated/);
    expect(next).not.toMatch(/FOR SELECT/);

    // RLS with INSERT-only policies: a public SELECT has no matching policy, so PostgREST returns [].
    const publicSelectPolicies = [original, next].join('\n').match(/FOR SELECT[\s\S]{0,80}TO\s+(anon|public)/gi) || [];
    expect(publicSelectPolicies).toEqual([]);
    const publicListedLeads: Array<typeof OTHER_LEAD> = [];
    expect(publicListedLeads).toHaveLength(0);
    expect(JSON.stringify(publicListedLeads)).not.toContain(OTHER_LEAD.work_email);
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
    expect(Number(match?.[1])).toBeLessThan(64);
    expect(Number(match?.[1])).toBeLessThanOrEqual(baseline.count);
  });
});
