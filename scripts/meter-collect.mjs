#!/usr/bin/env node
/**
 * Hourly meter collector cron entry (A-03).
 * Usage: node scripts/meter-collect.mjs
 * Requires ADMIN_SECRET + public site URL (or METER_COLLECT_URL).
 */
import { loadAdminSecret } from './load-admin-secret.mjs';

const base =
  process.env.METER_COLLECT_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const secret = loadAdminSecret();

if (!base || !secret) {
  console.error('[meter-collect] Missing METER_COLLECT_URL/SITE_URL or ADMIN_SECRET');
  process.exit(1);
}

const url = `${String(base).replace(/\/+$/, '')}/api/platform/meter/collect`;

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
  console.error('[meter-collect] failed', res.status, text.slice(0, 400));
  process.exit(1);
}
console.log('[meter-collect] ok', text.slice(0, 400));
