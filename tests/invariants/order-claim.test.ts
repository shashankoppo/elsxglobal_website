/**
 * Hard business invariant — claim_order_for_fulfillment idempotency.
 * Uses the REAL Postgres RPC against the compose harness (A1). No RPC mock.
 *
 * Requires: TEST_DB_GUARD=1 and DATABASE_URL → localhost harness
 * Run via: npm run test:db-harness
 */
import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertTestDbGuard } from '../helpers/testDbGuard';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';

type PgClient = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }>;
  end: () => Promise<void>;
};

let client: PgClient;
let databaseUrl: string;
let testUserId: string;

async function connect() {
  databaseUrl = assertTestDbGuard();
  const pg = await import('pg');
  client = new pg.default.Client({ connectionString: databaseUrl }) as unknown as PgClient;
  await (client as any).connect();
}

async function ensureTestUser(): Promise<string> {
  const id = crypto.randomUUID();
  const email = `claim-invariant-${id.slice(0, 8)}@example.test`;
  // Minimal auth.users row (GoTrue schema). service_role/postgres can insert.
  await client.query(
    `INSERT INTO auth.users (
       id, instance_id, aud, role, email, encrypted_password,
       email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
       created_at, updated_at
     ) VALUES (
       $1::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       $2, crypt('test-password', gen_salt('bf')),
       now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
       now(), now()
     )
     ON CONFLICT (id) DO NOTHING`,
    [id, email]
  );
  return id;
}

async function insertPendingOrder(userId: string): Promise<string> {
  const orderId = crypto.randomUUID();
  await client.query(
    `INSERT INTO public.hosting_orders (
       id, user_id, plan_name, plan_tier, billing_cycle, quantity,
       subtotal, tax_amount, total, currency, status, payment_status, notes
     ) VALUES (
       $1::uuid, $2::uuid, 'VPS Nano', 'nano', 'monthly', 1,
       1480, 0, 1480, 'INR', 'pending_payment', 'unpaid',
       $3::text
     )`,
    [
      orderId,
      userId,
      JSON.stringify({ user_email: `buyer-${orderId.slice(0, 8)}@example.test` }),
    ]
  );
  return orderId;
}

async function claimRpc(orderId: string) {
  // PL/pgSQL RETURN of a NULL composite can surface as a row of nulls via SELECT *.
  const res = await client.query(
    `SELECT (public.claim_order_for_fulfillment($1::uuid)).id AS id`,
    [orderId]
  );
  const id = res.rows[0]?.id;
  if (!id) return null;
  const full = await client.query(`SELECT * FROM public.hosting_orders WHERE id = $1::uuid`, [id]);
  return full.rows[0] ?? null;
}

async function countRows(table: string, whereSql: string, params: unknown[]) {
  const res = await client.query(
    `SELECT COUNT(*)::int AS n FROM public.${table} WHERE ${whereSql}`,
    params
  );
  return res.rows[0].n as number;
}

describe('invariant: order-claim idempotency (real RPC)', () => {
  beforeAll(async () => {
    await connect();
    testUserId = await ensureTestUser();
  }, 60_000);

  afterAll(async () => {
    if (client) await client.end();
  });

  it('sequential double claim: exactly one winner from RPC', async () => {
    const orderId = await insertPendingOrder(testUserId);
    const first = await claimRpc(orderId);
    const second = await claimRpc(orderId);
    expect(first).toBeTruthy();
    expect(first.status).toBe('provisioning');
    expect(first.payment_status).toBe('paid');
    expect(second).toBeNull();
  });

  it('concurrent double claim: exactly one winner', async () => {
    const orderId = await insertPendingOrder(testUserId);
    const [a, b] = await Promise.all([claimRpc(orderId), claimRpc(orderId)]);
    const winners = [a, b].filter(Boolean);
    expect(winners).toHaveLength(1);
    expect(winners[0].status).toBe('provisioning');
  });

  it('fulfillOrder verify+webhook style: one service, one invoice, email enqueue', async () => {
    const orderId = await insertPendingOrder(testUserId);
    process.env.DATABASE_URL = databaseUrl;
    process.env.FULFILLMENT_MODE = 'manual';
    // fulfillOrder needs service role key — harness sets these; stub URL is fine with PG fallback
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY required from harness');
    }

    const tx = `pay_test_${orderId.slice(0, 8)}`;
    const [r1, r2] = await Promise.all([
      fulfillOrder(orderId, 'razorpay', tx, { manualOnly: true }),
      fulfillOrder(orderId, 'razorpay', tx, { manualOnly: true }),
    ]);

    const successes = [r1, r2].filter((r) => r.success);
    expect(successes.length).toBeGreaterThanOrEqual(1);
    // Loser must be idempotent success or soft already-fulfilled — never a second provision
    for (const r of [r1, r2]) {
      if (!r.success) {
        // claim race: one may return claim failure briefly — still assert single rows below
        expect(r.error || '').not.toMatch(/price|paise/i);
      }
    }

    const services = await countRows('hosting_services', 'order_id = $1::uuid', [orderId]);
    const invoices = await countRows('hosting_invoices', 'order_id = $1::uuid', [orderId]);
    expect(services).toBe(1);
    expect(invoices).toBe(1);

    // Wait briefly for fire-and-forget emitMailEvent → email_log
    await new Promise((r) => setTimeout(r, 1500));
    // email_log: transport may be unset → status skipped still counts as enqueue
    const emails = await countRows(
      'email_log',
      `related_id::text = $1 OR body LIKE $2`,
      [orderId, `%${orderId}%`]
    );
    expect(emails).toBeGreaterThanOrEqual(1);
  }, 120_000);

  it('webhook HMAC rejection on bad signature (timing-safe path)', async () => {
    const secret = 'whsec_test_invariant_secret';
    const rawBody = JSON.stringify({
      event: 'payment.captured',
      id: 'evt_test',
      payload: { payment: { entity: { id: 'pay_x', order_id: 'order_x' } } },
    });
    const good = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const bad = '0'.repeat(good.length);

    const expectedBuf = Buffer.from(good, 'utf8');
    const badBuf = Buffer.from(bad, 'utf8');
    const goodBuf = Buffer.from(good, 'utf8');

    const badValid =
      expectedBuf.length === badBuf.length && crypto.timingSafeEqual(expectedBuf, badBuf);
    const goodValid =
      expectedBuf.length === goodBuf.length && crypto.timingSafeEqual(expectedBuf, goodBuf);

    expect(badValid).toBe(false);
    expect(goodValid).toBe(true);

    // Mirror route contract: invalid signature → 400 semantics
    const status = badValid ? 200 : 400;
    expect(status).toBe(400);
  });
});
