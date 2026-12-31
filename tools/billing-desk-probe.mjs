#!/usr/bin/env node
/**
 * Local billing desk probes. Hits localhost only.
 * Never writes production billing rows.
 *
 *   node tools/billing-desk-probe.mjs
 *   node tools/billing-desk-probe.mjs http://localhost:3000
 */

const BASE_URL = (process.argv[2] || process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(BASE_URL)) {
  console.error('Refusing non-local BASE_URL. Billing probes stay on the local harness.');
  process.exit(2);
}

let failures = 0;

async function check(name, fn) {
  const start = Date.now();
  try {
    await fn();
    console.log(`  [PASS] ${name} (${Date.now() - start}ms)`);
  } catch (err) {
    failures += 1;
    console.error(`  [FAIL] ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function fetchManual(path, opts = {}) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await fetch(`${BASE_URL}${path}`, {
        redirect: 'manual',
        signal: AbortSignal.timeout(30000),
        ...opts,
      });
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
  throw lastError;
}

function redirectedToLogin(res) {
  const loc = res.headers.get('location') || '';
  return [301, 302, 303, 307, 308].includes(res.status) && /\/portal\/login/.test(loc);
}

async function main() {
  console.log(`\n=== ELSxGlobal billing desk probe ===`);
  console.log(`Target: ${BASE_URL}\n`);

  await check('GET /api/health responds without leaking internals', async () => {
    const res = await fetchManual('/api/health');
    if (res.status !== 200 && res.status !== 503) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body.status !== 'healthy' && body.status !== 'degraded') throw new Error(`status=${body.status}`);
    console.log(`    health status=${body.status} http=${res.status}`);
  });

  const pages = [
    '/portal/billing',
    '/portal/billing/orders',
    '/portal/billing/wallet',
    '/portal/billing/subscriptions',
    '/portal/billing/return?payment=returned',
    '/portal/billing/return?payment=failed',
    '/portal/billing/return?payment=cancelled',
    '/portal/invoice',
    '/portal/quotes',
    '/portal/credit-notes',
    '/portal/usage',
  ];

  for (const path of pages) {
    await check(`GET ${path} requires a session or renders`, async () => {
      const res = await fetchManual(path);
      if (res.status === 200 || redirectedToLogin(res) || res.status === 401) return;
      throw new Error(`HTTP ${res.status}`);
    });
  }

  const guarded = [
    '/api/cloud/billing',
    '/api/cloud/billing?snapshot=true',
    '/api/portal/purchases',
    '/api/portal/credit-notes',
    '/api/portal/quotes',
    '/api/portal/usage/explorer?days=30',
    '/api/portal/invoices/00000000-0000-0000-0000-000000000000',
  ];

  for (const path of guarded) {
    await check(`GET ${path} is 401 without a session`, async () => {
      const res = await fetchManual(path);
      if (res.status !== 401) throw new Error(`HTTP ${res.status}`);
    });
  }

  await check('POST /api/checkout/create without a valid session/body fails closed', async () => {
    const res = await fetchManual('/api/checkout/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (![400, 401, 403].includes(res.status)) throw new Error(`HTTP ${res.status}`);
  });

  await check('POST /api/razorpay/verify without a session is 401', async () => {
    const res = await fetchManual('/api/razorpay/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        razorpay_order_id: 'order_probe',
        razorpay_payment_id: 'pay_probe',
        razorpay_signature: 'deadbeef',
        orderId: '00000000-0000-0000-0000-000000000000',
      }),
    });
    if (res.status !== 401) throw new Error(`HTTP ${res.status}`);
  });

  await check('POST /api/webhooks/razorpay without a signature is 400', async () => {
    const res = await fetchManual('/api/webhooks/razorpay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'payment.captured' }),
    });
    if (res.status !== 400) throw new Error(`HTTP ${res.status}`);
  });

  await check('POST /api/payments/create-charge without a session is 401', async () => {
    const res = await fetchManual('/api/payments/create-charge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoice_id: '00000000-0000-0000-0000-000000000000' }),
    });
    if (res.status !== 401) throw new Error(`HTTP ${res.status}`);
  });

  if (failures) {
    console.error(`\n${failures} billing probe(s) failed`);
    process.exit(1);
  }
  console.log('\nAll billing probes passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
