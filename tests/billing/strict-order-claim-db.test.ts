/**
 * W1.0 — DB-guarded: ENABLE_STRICT_ORDER_CLAIM=true uses claim_order_for_fulfillment
 * via PG when PostgREST RPC is unavailable; concurrent fulfill still exactly one winner.
 */
import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertTestDbGuard } from '../helpers/testDbGuard';
import { fulfillOrder, STRICT_ORDER_CLAIM_FLAG } from '@/lib/billing/orderFulfillment';
import pg from 'pg';

let client: pg.Client;
let databaseUrl: string;
let testUserId: string;

async function ensureTestUser(): Promise<string> {
  const id = crypto.randomUUID();
  const email = `strict-claim-${id.slice(0, 8)}@example.test`;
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

describe('W1.0 strict claim against harness DB', () => {
  beforeAll(async () => {
    databaseUrl = assertTestDbGuard();
    client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    testUserId = await ensureTestUser();
    process.env.DATABASE_URL = databaseUrl;
    process.env.FULFILLMENT_MODE = 'manual';
    process.env[STRICT_ORDER_CLAIM_FLAG] = 'true';
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY required from harness');
    }
  }, 60_000);

  afterAll(async () => {
    delete process.env[STRICT_ORDER_CLAIM_FLAG];
    if (client) await client.end();
  });

  it('N=2 fulfillOrder under STRICT claim: exactly one service + one invoice', async () => {
    const orderId = await insertPendingOrder(testUserId);
    const tx = `pay_strict_${orderId.slice(0, 8)}`;
    const [a, b] = await Promise.all([
      fulfillOrder(orderId, 'razorpay', tx, { manualOnly: true }),
      fulfillOrder(orderId, 'razorpay', tx, { manualOnly: true }),
    ]);
    for (const r of [a, b]) {
      expect(r.success).toBe(true);
      expect(r.failClosed).not.toBe(true);
    }
    const services = await client.query(
      `SELECT COUNT(*)::int AS n FROM public.hosting_services WHERE order_id = $1::uuid`,
      [orderId]
    );
    const invoices = await client.query(
      `SELECT COUNT(*)::int AS n FROM public.hosting_invoices WHERE order_id = $1::uuid`,
      [orderId]
    );
    expect(services.rows[0].n).toBe(1);
    expect(invoices.rows[0].n).toBe(1);
  }, 120_000);
});
