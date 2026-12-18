/**
 * Hard business invariant — claim_order_for_fulfillment idempotency.
 * Uses the REAL Postgres RPC + real webhook route against the compose harness (A1).
 *
 * Requires: TEST_DB_GUARD=1 and DATABASE_URL → localhost harness
 * Run via: npm run test:db-harness
 */
import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertTestDbGuard } from '../helpers/testDbGuard';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';
import { POST as razorpayWebhookPost } from '@/app/api/webhooks/razorpay/route';

import pg from 'pg';

let client: pg.Client;
let databaseUrl: string;
let testUserId: string;

/** Charter A5 — test secrets must use an obvious non-production prefix. */
const TEST_WEBHOOK_SECRET = 'whsec_test_invariant_secret_wave0';
const TEST_KEY_ID = 'rzp_test_invariant_key_id';
const TEST_KEY_SECRET = 'rzp_test_invariant_key_secret';

async function connect() {
  databaseUrl = assertTestDbGuard();
  client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
}

async function ensureTestUser(): Promise<string> {
  const id = crypto.randomUUID();
  const email = `claim-invariant-${id.slice(0, 8)}@example.test`;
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

async function insertPendingOrder(
  userId: string,
  opts?: { razorpayOrderId?: string }
): Promise<string> {
  const orderId = crypto.randomUUID();
  const rzp = opts?.razorpayOrderId ?? `order_test_${orderId.slice(0, 12)}`;
  await client.query(
    `INSERT INTO public.hosting_orders (
       id, user_id, plan_name, plan_tier, billing_cycle, quantity,
       subtotal, tax_amount, total, currency, status, payment_status, notes,
       razorpay_order_id
     ) VALUES (
       $1::uuid, $2::uuid, 'VPS Nano', 'nano', 'monthly', 1,
       1480, 0, 1480, 'INR', 'pending_payment', 'unpaid',
       $3::text, $4::text
     )`,
    [
      orderId,
      userId,
      JSON.stringify({ user_email: `buyer-${orderId.slice(0, 8)}@example.test` }),
      rzp,
    ]
  );
  return orderId;
}

async function claimRpc(orderId: string) {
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

/** Idempotency signal: exactly one payment_received enqueue for the order. */
async function waitForPaymentReceivedEmail(orderId: string, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const n = await countRows(
      'email_log',
      `template = 'payment_received' AND related_id::text = $1`,
      [orderId]
    );
    if (n >= 1) return n;
    await new Promise((r) => setTimeout(r, 250));
  }
  return countRows(
    'email_log',
    `template = 'payment_received' AND related_id::text = $1`,
    [orderId]
  );
}

function alreadyClaimedOutcome(r: { success: boolean; message?: string; error?: string }) {
  if (!r.success) return false;
  const msg = `${r.message || ''} ${r.error || ''}`.toLowerCase();
  return /already/.test(msg);
}

function installTestRazorpayEnv() {
  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  process.env.DATABASE_URL = databaseUrl;
  process.env.FULFILLMENT_MODE = 'manual';
}

function signBody(rawBody: string, secret: string) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

function paymentCapturedBody(eventId: string, paymentId: string, razorpayOrderId: string) {
  return JSON.stringify({
    event: 'payment.captured',
    id: eventId,
    payload: {
      payment: {
        entity: { id: paymentId, order_id: razorpayOrderId },
      },
    },
  });
}

describe('invariant: order-claim idempotency (real RPC)', () => {
  beforeAll(async () => {
    await connect();
    testUserId = await ensureTestUser();
    installTestRazorpayEnv();
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY required from harness');
    }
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

  async function assertFulfillmentPostConditions(
    orderId: string,
    results: Array<{ success: boolean; message?: string; error?: string }>
  ) {
    // Never throw / hard-fail the caller — every delivery must resolve.
    for (const r of results) {
      expect(r.success).toBe(true);
    }

    const losers = results.filter((r) => alreadyClaimedOutcome(r));
    const winners = results.filter((r) => r.success && !alreadyClaimedOutcome(r));
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(results.length - 1);

    const services = await countRows('hosting_services', 'order_id = $1::uuid', [orderId]);
    const invoices = await countRows('hosting_invoices', 'order_id = $1::uuid', [orderId]);
    expect(services).toBe(1);
    expect(invoices).toBe(1);

    // Single winner path enqueues payment_received once (not N times under concurrency).
    const emails = await waitForPaymentReceivedEmail(orderId);
    expect(emails).toBe(1);
  }

  it('N=2 simultaneous verify+webhook-style fulfillOrder: exactly one winner', async () => {
    const orderId = await insertPendingOrder(testUserId);
    const tx = `pay_test_${orderId.slice(0, 8)}`;
    const results = await Promise.all([
      fulfillOrder(orderId, 'razorpay', tx, { manualOnly: true }),
      fulfillOrder(orderId, 'razorpay', tx, { manualOnly: true }),
    ]);
    await assertFulfillmentPostConditions(orderId, results);
  }, 120_000);

  it('N=10 simultaneous mixed verify/webhook-style fulfillOrder: exactly one winner', async () => {
    const orderId = await insertPendingOrder(testUserId);
    const tx = `pay_test10_${orderId.slice(0, 8)}`;
    const deliveries = Array.from({ length: 10 }, (_, i) =>
      // Mix "verify-path" and "webhook-path" callers — both enter fulfillOrder.
      fulfillOrder(orderId, 'razorpay', `${tx}_${i % 2 === 0 ? 'verify' : 'webhook'}`, {
        manualOnly: true,
      })
    );
    const results = await Promise.all(deliveries);
    await assertFulfillmentPostConditions(orderId, results);
  }, 180_000);

  describe('razorpay webhook route HMAC (real handler)', () => {
    it('missing signature → 400', async () => {
      installTestRazorpayEnv();
      const res = await razorpayWebhookPost(
        new Request('http://localhost/api/webhooks/razorpay', {
          method: 'POST',
          body: '{}',
          headers: { 'content-type': 'application/json' },
        })
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/missing signature/i);
    });

    it('invalid signature → 400', async () => {
      installTestRazorpayEnv();
      const rawBody = paymentCapturedBody('evt_bad', 'pay_bad', 'order_bad');
      const res = await razorpayWebhookPost(
        new Request('http://localhost/api/webhooks/razorpay', {
          method: 'POST',
          body: rawBody,
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': '0'.repeat(64),
          },
        })
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/invalid signature/i);
    });

    it('valid signature (unknown order) → 200 with order-not-found warning', async () => {
      installTestRazorpayEnv();
      const uniq = crypto.randomUUID().slice(0, 8);
      const rawBody = paymentCapturedBody(
        `evt_ok_unknown_${uniq}`,
        `pay_ok_unknown_${uniq}`,
        `order_does_not_exist_${uniq}`
      );
      const sig = signBody(rawBody, TEST_WEBHOOK_SECRET);
      const res = await razorpayWebhookPost(
        new Request('http://localhost/api/webhooks/razorpay', {
          method: 'POST',
          body: rawBody,
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': sig,
          },
        })
      );
      // Characterize actual handler: 200 + received; warning when order missing.
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.received).toBe(true);
      if (body.warning) {
        expect(String(body.warning)).toMatch(/order not found/i);
      } else {
        // Duplicate-event short-circuit also 200 — still must not fulfill.
        expect(String(body.message || '')).toMatch(/duplicate|not found|received/i);
      }
    });

    it('valid signature delivered twice → second does not fulfill again', async () => {
      installTestRazorpayEnv();
      const rzpOrder = `order_hmac_${crypto.randomUUID().slice(0, 8)}`;
      const orderId = await insertPendingOrder(testUserId, { razorpayOrderId: rzpOrder });
      const eventId = `evt_dup_${orderId.slice(0, 8)}`;
      const paymentId = `pay_dup_${orderId.slice(0, 8)}`;
      const rawBody = paymentCapturedBody(eventId, paymentId, rzpOrder);
      const sig = signBody(rawBody, TEST_WEBHOOK_SECRET);
      const mkReq = () =>
        new Request('http://localhost/api/webhooks/razorpay', {
          method: 'POST',
          body: rawBody,
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': sig,
          },
        });

      const first = await razorpayWebhookPost(mkReq());
      expect(first.status).toBe(200);
      const firstBody = await first.json();
      expect(firstBody.received).toBe(true);

      const second = await razorpayWebhookPost(mkReq());
      expect(second.status).toBe(200);
      const secondBody = await second.json();
      expect(secondBody.received).toBe(true);
      // Duplicate event claim or already-fulfilled short-circuit — never a second provision.
      const dup =
        /duplicate/i.test(String(secondBody.message || '')) ||
        /already fulfilled/i.test(String(secondBody.message || '')) ||
        secondBody.fulfilled === false;
      expect(dup || secondBody.message === 'Already fulfilled' || secondBody.message === 'Duplicate event').toBe(
        true
      );

      const services = await countRows('hosting_services', 'order_id = $1::uuid', [orderId]);
      const invoices = await countRows('hosting_invoices', 'order_id = $1::uuid', [orderId]);
      expect(services).toBe(1);
      expect(invoices).toBe(1);
    }, 120_000);
  });
});
