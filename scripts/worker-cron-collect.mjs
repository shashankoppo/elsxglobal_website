#!/usr/bin/env node
/**
 * Worker cron collector. Fires due /w/<name>/ cron triggers on this deployment.
 * Usage: node scripts/worker-cron-collect.mjs
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.WORKER_CRON_COLLECT_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[worker-cron-collect] Missing WORKER_CRON_COLLECT_URL/SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/workers/cron-collect`;

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-admin-secret': secret,
  },
  body: '{}',
});

const text = await res.text();
if (!res.ok) {
  console.error('[worker-cron-collect] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[worker-cron-collect] ok', text.slice(0, 400));
