#!/usr/bin/env node
/**
 * Reclaim stuck orchestration jobs and process a due batch.
 * Usage: node scripts/orchestration-drain.mjs
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.ORCHESTRATION_DRAIN_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.MAIL_DRAIN_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[orchestration-drain] Missing SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/orchestration/drain`;

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-admin-secret': secret,
  },
  body: JSON.stringify({ limit: 10 }),
});

const text = await res.text();
if (!res.ok) {
  console.error('[orchestration-drain] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[orchestration-drain] ok', text.slice(0, 400));
